ALTER TABLE public.payment_attempts
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN paid_amount_sen bigint
    CHECK (paid_amount_sen IS NULL OR paid_amount_sen > 0);

ALTER TABLE public.payment_attempts
  DROP CONSTRAINT IF EXISTS payment_attempts_status_check;

ALTER TABLE public.payment_attempts
  ADD CONSTRAINT payment_attempts_status_check
  CHECK (status IN (
    'creating',
    'ready',
    'uncertain',
    'confirmed',
    'paid_unallocated'
  ));

CREATE OR REPLACE FUNCTION public.confirm_billplz_payment(
  p_order_id uuid,
  p_bill_id text,
  p_amount_sen bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_attempt public.payment_attempts%ROWTYPE;
  v_expected_amount_sen bigint;
BEGIN
  -- Lock the order first to maintain consistent lock ordering.
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Order not found'
    );
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.payment_attempts
  WHERE order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Payment attempt not found'
    );
  END IF;

  -- Validate the exact Billplz bill.
  IF p_bill_id IS NULL
     OR p_bill_id = ''
     OR v_attempt.bill_id IS DISTINCT FROM p_bill_id
     OR v_order.payment_bill_id IS DISTINCT FROM p_bill_id
     OR v_order.payment_provider IS DISTINCT FROM 'billplz' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Bill identity verification failed'
    );
  END IF;

  IF p_amount_sen IS NULL OR p_amount_sen <= 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid payment amount'
    );
  END IF;

  v_expected_amount_sen := round(v_order.total_amount * 100)::bigint;

  IF p_amount_sen <> v_attempt.amount_sen
     OR p_amount_sen <> v_expected_amount_sen THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Payment amount verification failed'
    );
  END IF;

  -- Repeated callbacks must never confirm stock twice.
  IF v_attempt.status = 'confirmed'
     AND v_order.payment_status = 'verified' THEN
    RETURN jsonb_build_object(
      'success', true,
      'status', 'confirmed',
      'duplicate', true
    );
  END IF;

  -- A late payment is recorded but never automatically fulfilled.
  IF v_attempt.status = 'paid_unallocated' THEN
    RETURN jsonb_build_object(
      'success', true,
      'status', 'paid_unallocated',
      'duplicate', true,
      'manual_review_required', true
    );
  END IF;

  IF v_attempt.status <> 'ready' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Payment attempt is not ready'
    );
  END IF;

  -- Do not fulfil orders whose reservation has expired or been released.
  IF v_order.payment_status <> 'awaiting_payment'
     OR v_order.order_status <> 'pending_payment'
     OR v_order.stock_reservation_status <> 'reserved'
     OR v_order.stock_reservation_expires_at IS NULL
     OR v_order.stock_reservation_expires_at <= clock_timestamp() THEN

    UPDATE public.payment_attempts
    SET status = 'paid_unallocated',
        paid_at = COALESCE(paid_at, now()),
        paid_amount_sen = p_amount_sen,
        updated_at = now()
    WHERE order_id = p_order_id;

    RETURN jsonb_build_object(
      'success', true,
      'status', 'paid_unallocated',
      'manual_review_required', true
    );
  END IF;

  -- This function and the following updates execute in the same transaction.
  PERFORM public.confirm_order_stock(p_order_id);

  UPDATE public.orders
  SET payment_status = 'verified',
      payment_amount = p_amount_sen::numeric / 100,
      payment_paid_at = now(),
      order_status = 'processing',
      updated_at = now()
  WHERE id = p_order_id;

  UPDATE public.payment_attempts
  SET status = 'confirmed',
      paid_at = now(),
      paid_amount_sen = p_amount_sen,
      updated_at = now()
  WHERE order_id = p_order_id;

  RETURN jsonb_build_object(
    'success', true,
    'status', 'confirmed',
    'duplicate', false
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_billplz_payment(uuid, text, bigint)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.confirm_billplz_payment(uuid, text, bigint)
  TO service_role;
