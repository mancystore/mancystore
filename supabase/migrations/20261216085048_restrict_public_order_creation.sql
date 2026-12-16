-- Disable direct public order creation while storefront purchasing is closed.
-- Keep service_role execution for controlled server-side operations.
REVOKE EXECUTE ON FUNCTION public.create_order_with_stock_reservation(
  text, text, text, text, text, text, text, text, text, jsonb
) FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.create_order_with_stock_reservation(
  text, text, text, text, text, text, text, text, text, jsonb
) FROM anon, authenticated;