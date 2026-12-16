import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

type CreatePaymentBody = {
  order_id?: string;
  tracking_token?: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default {
  fetch: withSupabase(
    { auth: ["publishable", "secret"] },
    async (req, ctx) => {
      if (req.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

      let body: CreatePaymentBody;

      try {
        body = await req.json();
      } catch {
        return json({ error: "Invalid JSON body" }, 400);
      }

      const orderId = body.order_id?.trim();
      const token = body.tracking_token?.trim();

      if (!orderId || !isUuid(orderId)) {
        return json({ error: "A valid order_id is required" }, 400);
      }

      if (!token || !/^[0-9a-f]{64}$/i.test(token)) {
        return json({ error: "A valid tracking token is required" }, 401);
      }

      const apiKey = Deno.env.get("BILLPLZ_API_KEY");
      const collectionId = Deno.env.get("BILLPLZ_COLLECTION_ID");
      const callbackUrl = Deno.env.get("BILLPLZ_CALLBACK_URL");
      const redirectUrl = Deno.env.get("BILLPLZ_REDIRECT_URL");
      const apiBase = (
        Deno.env.get("BILLPLZ_API_BASE_URL") ||
        "https://www.billplz-sandbox.com"
      ).replace(/\/+$/, "");

      if (!apiKey || !collectionId || !callbackUrl) {
        return json({
          error: "Billplz server configuration is incomplete",
        }, 503);
      }

      const tokenHash = await hashToken(token);

      const { data: attempt, error: beginError } =
        await ctx.supabaseAdmin.rpc("begin_billplz_payment", {
          p_order_id: orderId,
          p_tracking_token_hash: tokenHash,
        });

      if (beginError || !attempt) {
        return json({ error: "Could not initialise payment" }, 500);
      }

      if (attempt.status === "ready" && attempt.payment_url) {
        return json({
          success: true,
          provider: "billplz",
          payment_url: attempt.payment_url,
          bill_id: attempt.bill_id,
        });
      }

      if (!attempt.success || attempt.status !== "creating") {
        return json({
          error: attempt.error || "Payment attempt cannot be created",
          status: attempt.status,
        }, 409);
      }

      const amount = Number(attempt.amount_sen);

      if (!Number.isSafeInteger(amount) || amount <= 0) {
        await ctx.supabaseAdmin.rpc("mark_billplz_payment_uncertain", {
          p_order_id: orderId,
        });
        return json({ error: "Invalid payment amount" }, 500);
      }

      const customerName = String(attempt.customer_name || "MNC Customer")
        .trim()
        .slice(0, 20) || "MNC Customer";

      const form = new URLSearchParams({
        collection_id: collectionId,
        email: String(attempt.email),
        name: customerName,
        amount: String(amount),
        description: `MNC Order ${attempt.order_number}`,
        callback_url: callbackUrl,
        reference_1_label: "Order",
        reference_1: String(attempt.order_number),
      });

      if (redirectUrl) {
        form.set("redirect_url", redirectUrl);
      }

      let bill: { id?: string; url?: string };

      try {
        const response = await fetch(`${apiBase}/api/v3/bills`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${btoa(`${apiKey}:`)}`,
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: form.toString(),
        });

        if (!response.ok) {
          await ctx.supabaseAdmin.rpc("mark_billplz_payment_uncertain", {
            p_order_id: orderId,
          });
          return json({
            error: "Billplz did not confirm bill creation. Reconciliation is required before retrying.",
          }, 502);
        }

        bill = await response.json();
      } catch {
        await ctx.supabaseAdmin.rpc("mark_billplz_payment_uncertain", {
          p_order_id: orderId,
        });
        return json({
          error: "Bill creation outcome is uncertain. Do not retry automatically; reconciliation is required.",
        }, 502);
      }

      if (
        typeof bill.id !== "string" ||
        typeof bill.url !== "string" ||
        !bill.url.startsWith("https://")
      ) {
        await ctx.supabaseAdmin.rpc("mark_billplz_payment_uncertain", {
          p_order_id: orderId,
        });
        return json({
          error: "Billplz returned an incomplete response. Reconciliation is required.",
        }, 502);
      }

      const { data: completed, error: completeError } =
        await ctx.supabaseAdmin.rpc("complete_billplz_payment", {
          p_order_id: orderId,
          p_bill_id: bill.id,
          p_bill_url: bill.url,
        });

      if (completeError || !completed?.success) {
        return json({
          error: "Bill was created but could not be saved. Do not create another bill; reconciliation is required.",
        }, 502);
      }

      return json({
        success: true,
        provider: "billplz",
        payment_url: bill.url,
        bill_id: bill.id,
        payment_status: "awaiting_payment",
      });
    },
  ),
};