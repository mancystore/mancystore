# MancyStore — Current Engineering Handoff

Last verified: 2026-12-16. Read this current snapshot before continuing. Historical phase-2 notes remain in `DEVELOPMENT_PROGRESS.md`.

## Current state

- Branch: `phase-4-frontend-backend-integration` (local only; no upstream configured).
- Supabase production project: `ipnfdutehvbettrjtjio` (`ACTIVE_HEALTHY`). Do not expose or copy credentials.
- Production `create-payment` and `confirm-payment` are active version 4, JWT verification enabled, and return HTTP 503 without changing payment/order data.
- The production migration history lists the four local migration versions. `create_order_with_stock_reservation` cannot be executed by `anon` or `authenticated`; service-role access is retained.
- Production product, variant and profile tables are empty. Existing orders remain; no customer fields were read in the latest review.
- Store purchases, add-to-cart and checkout remain disabled.
- `/#/admin` now hosts a local sign-in/admin-role gate. It verifies the Supabase user and `is_admin()` result. No account is provisioned and the page does not manage orders.
- Local Billplz creation and signed callback files exist, but the webhook is not deployed. The account-dependent Billplz credentials and sandbox validation remain outstanding.
- Latest checks: `npm.cmd run test:payment-security` passed (4/4); `npm.cmd run lint` passed; `npm.cmd run build` passed.

## Working-tree safety

The working tree contains pre-existing modified and untracked files, backups and notes. Preserve all of them. Do not reset, clean, stash, switch branches, commit or push unless the owner separately instructs it.

## Next tasks, in order

1. Complete the schema-only baseline export and verify backup/PITR and a separate-project restore rehearsal before any production DDL.
2. Implement and test verified guest order claims using single-use, expiring proofs; leave existing orders unclaimed until their owners prove email control.
3. Provision the first admin through a controlled Supabase owner workflow; never permit public role assignment.
4. Complete Billplz sandbox configuration and lifecycle verification after merchant registration; do not deploy the local webhook or enable checkout until tested.
5. Obtain approved catalog/inventory and official assets, select a domain/host, complete browser and end-to-end checks, then prepare release review.

## Current blockers

- Billplz merchant account, collection and X Signature credentials are not available.
- No admin profile is provisioned.
- The remote product and variant catalog is empty; no approved launch inventory has been provided.
- Netlify is recommended for hosting, but provider and production domain are not selected; production release authorization has not been confirmed.

## Verification commands

```powershell
npm.cmd run lint
npm.cmd run build
```
