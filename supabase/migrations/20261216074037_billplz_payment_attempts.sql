CREATE TABLE public.payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'creating'
    CHECK (status IN ('creating', 'ready', 'uncertain')),
  bill_id text UNIQUE,
  bill_url text,
  amount_sen bigint NOT NULL CHECK (amount_sen > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_attempts_ready_fields_check
    CHECK (status <> 'ready' OR (bill_id IS NOT NULL AND bill_url IS NOT NULL))
);

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_attempts FROM anon, authenticated;
GRANT ALL ON public.payment_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.begin_billplz_payment(
  p_order_id uuid,
  p_tracking_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_attempt public.payment_attempts%ROWTYPE;
  v_amount_sen bigint;
BEGIN
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found');
  END IF;

  IF v_order.tracking_token_hash IS DISTINCT FROM lower(p_tracking_token_hash) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid order credentials');
  END IF;

  IF v_order.payment_status <> 'awaiting_payment'
     OR v_order.order_status <> 'pending_payment' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order is not awaiting payment');
  END IF;

  IF v_order.stock_reservation_status <> 'reserved'
     OR v_order.stock_reservation_expires_at IS NULL
     OR v_order.stock_reservation_expires_at <= now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Stock reservation has expired');
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.payment_attempts
  WHERE order_id = p_order_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.status = 'ready' THEN
      RETURN jsonb_build_object(
        'success', true,
        'status', 'ready',
        'bill_id', v_attempt.bill_id,
        'payment_url', v_attempt.bill_url
      );
    END IF;

    RETURN jsonb_build_object(
      'success', false,
      'status', v_attempt.status,
      'error', 'A payment attempt already exists and requires reconciliation'
    );
  END IF;

  v_amount_sen := round(v_order.total_amount * 100)::bigint;

  IF v_amount_sen <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid payment amount');
  END IF;

  INSERT INTO public.payment_attempts (order_id, amount_sen)
  VALUES (p_order_id, v_amount_sen);

  RETURN jsonb_build_object(
    'success', true,
    'status', 'creating',
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'customer_name', v_order.customer_name,
    'email', v_order.email,
    'amount_sen', v_amount_sen
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_billplz_payment(
  p_order_id uuid,
  p_bill_id text,
  p_bill_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_attempt public.payment_attempts%ROWTYPE;
BEGIN
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Order not found');
  END IF;

  SELECT *
  INTO v_attempt
  FROM public.payment_attempts
  WHERE order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Payment attempt not found');
  END IF;

  IF v_attempt.status = 'ready' THEN
    IF v_attempt.bill_id = p_bill_id THEN
      RETURN jsonb_build_object('success', true, 'status', 'ready');
    END IF;

    RETURN jsonb_build_object('success', false, 'error', 'Bill ID conflict');
  END IF;

  IF v_attempt.status <> 'creating' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Attempt requires reconciliation');
  END IF;

  UPDATE public.payment_attempts
  SET status = 'ready',
      bill_id = p_bill_id,
      bill_url = p_bill_url,
      updated_at = now()
  WHERE order_id = p_order_id;

  UPDATE public.orders
  SET payment_provider = 'billplz',
      payment_bill_id = p_bill_id,
      updated_at = now()
  WHERE id = p_order_id
    AND payment_status = 'awaiting_payment'
    AND order_status = 'pending_payment';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order state changed while creating payment';
  END IF;

  RETURN jsonb_build_object('success', true, 'status', 'ready');
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_billplz_payment_uncertain(
  p_order_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  UPDATE public.payment_attempts
  SET status = 'uncertain',
      updated_at = now()
  WHERE order_id = p_order_id
    AND status = 'creating';
$function$;

REVOKE ALL ON FUNCTION public.begin_billplz_payment(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_billplz_payment(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_billplz_payment_uncertain(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.begin_billplz_payment(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_billplz_payment(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_billplz_payment_uncertain(uuid) TO service_role;