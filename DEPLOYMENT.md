# MancyStore Deployment Status

Last verified: 2026-12-16.

## Current state

- The frontend is a Vite static SPA; `npm.cmd run build` generates `dist/`.
- No hosting provider, production frontend URL, custom domain, or automated deployment configuration was identified in this repository.
- Hosting recommendation: Netlify for this Vite static SPA. Netlify currently documents that its Free plan permits commercial projects within its credit limit; set usage notifications and do not enable automatic paid usage until the business approves a budget. Move to a paid plan when production support, collaboration, or usage needs require it. See [Netlify commercial-use guidance](https://www.netlify.com/solutions/web-applications/) and [current plan details](https://www.netlify.com/pricing/).
- Do not use Vercel Hobby for this commercial storefront: Vercel describes Hobby as personal/non-commercial use; its current Pro plan is $20/month before taxes and usage. See [Vercel pricing and plan restrictions](https://vercel.com/pricing).
- The production hostname/domain remains undecided and must be owner-selected before configuring Auth redirect allowlists or final deployment.
- Product source recommendation: use an owner-approved CSV maintained by the business (SKU, product/variant details, MYR prices, approved image references, and physically verified stock counts). A blank header-only import template is at `catalog-import-template.csv`. Prototype frontend catalog data is not an authoritative source and must not be loaded into production.
- No frontend deployment was performed in this milestone.
- The local `billplz-webhook` imports `supabase/functions/billplz-webhook/security.ts`; include this file with `index.ts` in any future Edge Function deployment bundle.
- The current migration folder is not a fresh-database bootstrap, and the configured seed file is missing. Do not treat a migration replay or local reset as a recovery plan; first establish and verify a complete baseline and backup/restore procedure.
- Supabase project reference is `ipnfdutehvbettrjtjio`; deployed mock payment endpoints remain unavailable and JWT-protected.
- The application route `/#/admin` uses a URL fragment and does not require a static host rewrite. Supabase Auth redirect URLs must still be configured for the selected final domain if the authentication flow requires redirects.
- Sales remain disabled. Do not deploy Billplz functions or enable checkout until merchant setup, approved catalog/inventory and sandbox tests are complete.

## Environment configuration

Client build expects `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. These are public client configuration values and must be set in the chosen host environment; do not place service-role or Billplz secrets in Vite client variables.

Server-only payment configuration belongs in Supabase Edge Function secrets, including the Billplz API key, X Signature key, collection ID, callback URL and redirect URL. No secret values are recorded here.

## Release gate

1. Confirm the hosting provider, production URL and domain ownership.
2. Verify production Auth signup, email confirmation, password requirements, redirect allowlist and first-admin provisioning.
3. Load owner-approved product, variant, price, image and inventory data.
4. Complete Billplz sandbox testing, including invalid and repeated callbacks; do not use production orders for test traffic.
5. Complete customer history, admin order tools, RLS review, backup/recovery and monitoring checks.
6. Build and deploy the frontend only after the owner approves the concrete release. Live payment processing requires separate explicit authorization.
