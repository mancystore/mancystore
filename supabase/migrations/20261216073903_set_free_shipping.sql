
CREATE OR REPLACE FUNCTION public.create_order_with_stock_reservation(
  p_customer_name text,
  p_email text,
  p_phone text,
  p_address_line_1 text,
  p_address_line_2 text,
  p_city text,
  p_state text,
  p_postal_code text,
  p_notes text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
DECLARE
  v_order_id uuid;
  v_order_number text;
  v_tracking_token text;
  v_tracking_token_hash text;
  v_subtotal numeric(12,2);
  v_item_count integer;
  v_unique_count integer;
  v_valid_count integer;
  v_total_quantity integer;
BEGIN
  IF NULLIF(btrim(p_customer_name), '') IS NULL
     OR NULLIF(btrim(p_email), '') IS NULL
     OR NULLIF(btrim(p_phone), '') IS NULL
     OR NULLIF(btrim(p_address_line_1), '') IS NULL
     OR NULLIF(btrim(p_city), '') IS NULL
     OR NULLIF(btrim(p_state), '') IS NULL
     OR NULLIF(btrim(p_postal_code), '') IS NULL
  THEN
    RAISE EXCEPTION 'Required customer details are missing';
  END IF;

  IF p_items IS NULL
     OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) = 0
     OR jsonb_array_length(p_items) > 50
  THEN
    RAISE EXCEPTION 'Invalid order items';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_items)
      AS x(variant_id uuid, quantity integer)
    WHERE x.variant_id IS NULL
       OR x.quantity IS NULL
       OR x.quantity < 1
       OR x.quantity > 99
  ) THEN
    RAISE EXCEPTION 'Invalid product variant or quantity';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT variant_id),
    COALESCE(SUM(quantity), 0)
  INTO
    v_item_count,
    v_unique_count,
    v_total_quantity
  FROM jsonb_to_recordset(p_items)
    AS x(variant_id uuid, quantity integer);

  IF v_item_count = 0 OR v_total_quantity > 100 THEN
    RAISE EXCEPTION 'Invalid order quantity';
  END IF;

  SELECT COUNT(*)
  INTO v_valid_count
  FROM (
    SELECT DISTINCT variant_id
    FROM jsonb_to_recordset(p_items)
      AS x(variant_id uuid, quantity integer)
  ) requested
  JOIN public.product_variants pv
    ON pv.id = requested.variant_id
  JOIN public.products p
    ON p.id = pv.product_id
  WHERE pv.is_active = true
    AND p.is_active = true
    AND p.approval_status = 'approved';

  IF v_valid_count <> v_unique_count THEN
    RAISE EXCEPTION 'One or more products are unavailable';
  END IF;

  PERFORM p.id
  FROM public.products p
  JOIN public.product_variants pv
    ON pv.product_id = p.id
  WHERE pv.id IN (
    SELECT DISTINCT variant_id
    FROM jsonb_to_recordset(p_items)
      AS x(variant_id uuid, quantity integer)
  )
  ORDER BY p.id, pv.id
  FOR SHARE OF p, pv;

  SELECT SUM(p.price * requested.quantity)
  INTO v_subtotal
  FROM (
    SELECT variant_id, SUM(quantity)::integer AS quantity
    FROM jsonb_to_recordset(p_items)
      AS x(variant_id uuid, quantity integer)
    GROUP BY variant_id
  ) requested
  JOIN public.product_variants pv
    ON pv.id = requested.variant_id
  JOIN public.products p
    ON p.id = pv.product_id
  WHERE pv.is_active = true
    AND p.is_active = true
    AND p.approval_status = 'approved';

  v_order_id := gen_random_uuid();

  v_order_number :=
    'MNC-' ||
    to_char(clock_timestamp(), 'YYMMDD') ||
    '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  v_tracking_token :=
    encode(extensions.gen_random_bytes(32), 'hex');

  v_tracking_token_hash :=
    encode(
      extensions.digest(v_tracking_token, 'sha256'),
      'hex'
    );

  INSERT INTO public.orders (
    id,
    order_number,
    tracking_token_hash,
    customer_name,
    email,
    phone,
    address_line_1,
    address_line_2,
    city,
    state,
    postal_code,
    notes,
    subtotal,
    shipping_fee,
    total_amount
  )
  VALUES (
    v_order_id,
    v_order_number,
    v_tracking_token_hash,
    btrim(p_customer_name),
    lower(btrim(p_email)),
    btrim(p_phone),
    btrim(p_address_line_1),
    NULLIF(btrim(p_address_line_2), ''),
    btrim(p_city),
    btrim(p_state),
    btrim(p_postal_code),
    NULLIF(btrim(p_notes), ''),
    v_subtotal,
    NULL,
    v_subtotal
  );

  INSERT INTO public.order_items (
    order_id,
    product_id,
    product_variant_id,
    product_name,
    size,
    color,
    quantity,
    unit_price,
    line_total
  )
  SELECT
    v_order_id,
    p.product_code,
    pv.id,
    p.name,
    pv.size,
    pv.color_name,
    requested.quantity,
    p.price,
    p.price * requested.quantity
  FROM (
    SELECT variant_id, SUM(quantity)::integer AS quantity
    FROM jsonb_to_recordset(p_items)
      AS x(variant_id uuid, quantity integer)
    GROUP BY variant_id
  ) requested
  JOIN public.product_variants pv
    ON pv.id = requested.variant_id
  JOIN public.products p
    ON p.id = pv.product_id;

  PERFORM public.reserve_order_stock(v_order_id);

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'tracking_token', v_tracking_token,
    'subtotal', v_subtotal,
    'stock_reservation_status', 'reserved',
    'stock_reservation_expires_at',
      (
        SELECT stock_reservation_expires_at
        FROM public.orders
        WHERE id = v_order_id
      )
  );
END;
$function$;
