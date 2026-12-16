import "@supabase/functions-js/edge-runtime.d.ts";
import {
  constantTimeEqual,
  createSignature,
  MAX_CALLBACK_BODY_BYTES,
  MAX_CALLBACK_PARAMETERS,
  parseSignedCallbackParams,
  readLimitedBody,
} from "./security.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/x-www-form-urlencoded")) {
    return json({ error: "Unsupported content type" }, 415);
  }

  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_CALLBACK_BODY_BYTES) {
    return json({ error: "Callback body is too large" }, 413);
  }

  const signatureKey = Deno.env.get("BILLPLZ_X_SIGNATURE_KEY");
  const collectionId = Deno.env.get("BILLPLZ_COLLECTION_ID");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!signatureKey || !collectionId || !supabaseUrl || !serviceRoleKey) {
    return json({ error: "Webhook server configuration is incomplete" }, 503);
  }

  let rawBody: string;

  try {
    rawBody = await readLimitedBody(req.body);
  } catch (error) {
    if (error instanceof RangeError) {
      return json({ error: "Callback body is too large" }, 413);
    }
    return json({ error: "Invalid or oversized callback body" }, 400);
  }

  const params = new URLSearchParams(rawBody);
  if (params.size > MAX_CALLBACK_PARAMETERS) {
    return json({ error: "Too many callback parameters" }, 400);
  }

  const signedParams = parseSignedCallbackParams(params);
  if (!signedParams) {
    return json({ error: "Duplicate callback parameter" }, 400);
  }

  const { fields, signature: receivedSignature } = signedParams;

  if (!receivedSignature) {
    return json({ error: "Missing callback signature" }, 401);
  }

  let expectedSignature: string;

  try {
    expectedSignature = await createSignature(fields, signatureKey);
  } catch {
    return json({ error: "Signature verification failed" }, 500);
  }

  if (!constantTimeEqual(receivedSignature.toLowerCase(), expectedSignature)) {
    return json({ error: "Invalid callback signature" }, 401);
  }

  const billId = params.get("id");
  const callbackCollection = params.get("collection_id");
  const paid = params.get("paid");
  const state = params.get("state");
  const amount = params.get("amount");

  if (
    !billId ||
    !callbackCollection ||
    callbackCollection !== collectionId ||
    !amount ||
    !/^[1-9][0-9]*$/.test(amount)
  ) {
    return json({ error: "Invalid callback payment details" }, 400);
  }

  if (paid === "true" && state !== "paid") {
    return json({ error: "Inconsistent paid status" }, 400);
  }

  if (state === "paid" && paid !== "true") {
    return json({ error: "Inconsistent bill state" }, 400);
  }

  if (paid !== "true" && paid !== "false") {
    return json({ error: "Invalid paid value" }, 400);
  }

  if (!["paid", "due", "deleted"].includes(state || "")) {
    return json({ error: "Invalid bill state" }, 400);
  }

  const amountSen = Number(amount);

  if (!Number.isSafeInteger(amountSen) || amountSen <= 0) {
    return json({ error: "Invalid payment amount" }, 400);
  }

  const query = new URLSearchParams({
    select: "order_id,bill_id,amount_sen,status",
    bill_id: `eq.${billId}`,
    limit: "1",
  });

  let databaseResponse: Response;

  try {
    databaseResponse = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/payment_attempts?${query}`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: "application/json",
        },
      },
    );
  } catch {
    return json({ error: "Payment verification temporarily unavailable" }, 503);
  }

  if (!databaseResponse.ok) {
    return json({ error: "Could not verify payment record" }, 503);
  }

  let attempts: unknown;

  try {
    attempts = await databaseResponse.json();
  } catch {
    return json({ error: "Invalid payment verification response" }, 503);
  }

  if (!Array.isArray(attempts) || attempts.length !== 1) {
    return json({ error: "Unknown bill reference" }, 404);
  }

  const attempt = attempts[0];

  if (
    attempt.bill_id !== billId ||
    !["ready", "confirmed", "paid_unallocated"].includes(attempt.status) ||
    String(attempt.amount_sen) !== amount
  ) {
    return json({ error: "Bill does not match the payment record" }, 409);
  }

  if (paid === "false") {
    return json({
      success: true,
      received: true,
      payment_status: "not_paid",
    });
  }

  let rpcResponse: Response;

  try {
    rpcResponse = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/confirm_billplz_payment`,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          p_order_id: attempt.order_id,
          p_bill_id: billId,
          p_amount_sen: amountSen,
        }),
      },
    );
  } catch {
    return json({ error: "Payment confirmation temporarily unavailable" }, 503);
  }

  if (!rpcResponse.ok) {
    return json({ error: "Atomic payment confirmation failed" }, 503);
  }

  let confirmation: unknown;

  try {
    confirmation = await rpcResponse.json();
  } catch {
    return json({ error: "Invalid payment confirmation response" }, 503);
  }

  if (
    typeof confirmation !== "object" ||
    confirmation === null ||
    !("success" in confirmation) ||
    confirmation.success !== true ||
    !("status" in confirmation)
  ) {
    return json({ error: "Payment confirmation was not accepted" }, 409);
  }

  if (
    confirmation.status !== "confirmed" &&
    confirmation.status !== "paid_unallocated"
  ) {
    return json({ error: "Unexpected payment confirmation status" }, 503);
  }

  return json({
    success: true,
    received: true,
    payment_status: confirmation.status,
    duplicate: "duplicate" in confirmation
      ? confirmation.duplicate === true
      : false,
    manual_review_required: confirmation.status === "paid_unallocated",
  });
});
