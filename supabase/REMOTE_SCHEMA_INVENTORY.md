# Supabase Production Schema Inventory

Read-only inventory for project `ipnfdutehvbettrjtjio`, checked 2026-12-16. No customer, order, or payment row contents are included here.

## Migration history

The local folder currently contains four migrations:

- `20261216073903_set_free_shipping.sql`
- `20261216074037_billplz_payment_attempts.sql`
- `20261216074209_atomic_billplz_payment_confirmation.sql`
- `20261216085048_restrict_public_order_creation.sql`

The remote migration ledger contains the same four versions. The first three match the earlier report that counted the initial local migration set; the fourth is the later containment migration. A migration ledger is not a complete schema snapshot and cannot establish that every existing object originated from these files.

The direct MCP read is the current authoritative check: it returned all four versions. The previously reported “zero applied” result does not match this current production ledger. The precise cause of the earlier result cannot be proved without its command and target. The local `supabase/config.toml` project name is `MancyStore-Development`, and there is no local `.supabase` link directory in this checkout, so an unlinked CLI or a query against a different target is a plausible source of the discrepancy. The CLI itself could not be used here: PowerShell blocked its script wrapper, and the command shim then failed to write telemetry outside the permitted workspace. No escalation was requested.

## Existing schema and access controls

The remote application tables include `profiles`, `products`, `product_variants`, `orders`, `order_items`, and `payment_proofs`, plus `payment_attempts` created by the Billplz migration. The core application tables are not created by the current local migration folder; the order-creation migration replaces a routine that assumes those relations and the stock routines already exist. `reserve_order_stock`, `confirm_order_stock`, `release_order_stock`, and `expire_stock_reservations` are present remotely but have no creation migrations in this folder. `confirm_mock_payment` is also present remotely but is absent from these local migrations. `supabase/config.toml` references a seed file that is absent. Consequently these files are not a clean-database bootstrap or a complete reproducible baseline.

The inspected remote definitions of `create_order_with_stock_reservation`, `begin_billplz_payment`, `complete_billplz_payment`, `mark_billplz_payment_uncertain`, and `confirm_billplz_payment` match the corresponding local migration logic. The payment-attempt status constraint reflects the follow-on confirmation migration (`creating`, `ready`, `uncertain`, `confirmed`, `paid_unallocated`). The migration called `set_free_shipping` inserts `shipping_fee` as NULL and sets total to subtotal; do not infer shipping policy from that filename.

RLS is enabled on the inspected application tables. Public product reads are scoped to active and approved products; public variant reads are scoped to active variants under active approved products. Admin policies use `public.is_admin()`. Inspected order, order-item, payment-proof and profile policies do not provide a customer self-service order-claim path. No customer ownership field/claim flow is currently wired into the storefront.

The admin gate is backed by `public.is_admin()`, which checks `auth.uid()` against `profiles.role = 'admin'`; the function has an empty `search_path` and is executable by `authenticated` and `service_role`. The profile role constraint allows only `admin`. No first-admin profile has been provisioned. Do not grant admin via user-editable auth metadata or public signup.

No ordinary row triggers are installed on the inspected public application tables. The DDL event trigger `ensure_rls` is bound to `public.rls_auto_enable()`; additional event triggers belong to Supabase/Postgres extensions. The `rls_auto_enable()` event-trigger function has EXECUTE ACL entries for PUBLIC, anon, authenticated, and service_role. Its event-trigger return type prevents ordinary direct invocation, but the broad ACL is a review item and was not changed. Inventory, order-creation and payment-confirmation routines inspected are privileged operations; their EXECUTE grants are limited to `service_role`, except `is_admin()` which is available to authenticated clients. Direct anon/authenticated execution of `create_order_with_stock_reservation` was revoked by the containment migration.

## Migration reconciliation and preservation

The remote tables predate or were created outside the complete local migration set. Supabase migration history tracks recorded migration versions, not every historical manual DDL action. A database can therefore have tables and functions while the repository lacks their original creation migrations. The safe reconciliation is to capture a schema-only baseline, compare definitions and grants, and then create a reviewed forward-only baseline/history plan. Do not replay current migrations into production or mark arbitrary versions as applied based on table names alone.

Before any future production DDL: take and verify a recoverable backup; export schema only; compare table columns, constraints, indexes, triggers, function definitions, grants, and RLS policies; test forward changes on an isolated branch/project; and verify row counts without selecting customer values. Backup/restore status was not available via the connected Supabase tools, so it remains unverified and is a hard gate. Preserve the existing orders and inventory in place. Avoid destructive table recreation, truncation, implicit seeds, and stock reset scripts. Any eventual data backfill must be additive, keyed by stable existing IDs/SKUs, idempotent, and separately reviewed.

## Known gaps and next actions

- Full original core-schema creation history is missing from this repository.
- There is no self-service guest-order claim structure or verified claim endpoint documented as deployed.
- No first-admin profile is provisioned.
- No migration has been applied as part of this inventory.
- Obtain a schema-only dump and compare every object against source before planning an additive migration. Keep production rows private during that process.
- Verify the current automated backup/point-in-time recovery window and perform a restore rehearsal in a separate project before any production DDL.
- Reconcile the RLS event-trigger function's broad EXECUTE ACL with Supabase guidance; do not alter the trigger as part of migration reconciliation without a reviewed change plan.
