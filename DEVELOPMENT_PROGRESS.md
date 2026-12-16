# MNC — DEVELOPMENT PROGRESS & VERIFIED HISTORY

## 0. Current Production Execution Status (Verified 2026-12-16)

### Owner decisions and active blockers

- Local branch naming is aligned to the active implementation: `phase-4-frontend-backend-integration`. The existing branch history and current working tree are kept intact; no remote branch was created or changed.
- Customer checkout remains guest checkout; customer history should be enabled through an email-verified, single-use order claim flow. Existing orders stay unclaimed until their owners prove control of the order email. This is a design decision; the flow is not implemented or deployed.
- Use a business-approved CSV as the source of product names, prices, variants, official asset approvals, and physically verified stock. `catalog-import-template.csv` is header-only. Prototype catalog data is not production input.
- Recommended hosting is Netlify for the Vite SPA, beginning on Free only while usage stays within its commercial-use allowance and with no automatic paid usage; upgrade after an owner-approved budget. Production domain remains undecided. See `DEPLOYMENT.md`.
- The Supabase MCP connector does not expose an Auth invite-user operation. The connected browser was not signed into the Supabase Dashboard, so the initial admin invitation was not sent. No credentials were requested or used.
- `supabase/REMOTE_SCHEMA_INVENTORY.md` records the schema-only baseline findings; no database writes or migrations were made for this update. Current MCP reads confirm four remote migration versions match the four local migration files. The earlier “zero applied” report is stale or came from a different/unlinked CLI target; its exact cause remains unverified. The CLI could not run because its wrapper/telemetry writes were blocked by environment permissions.

| Directive phase | Status | Evidence and remaining acceptance work |
|---|---|---|
| 1. Foundation & architecture | **In Progress — baseline gap found** | Production history lists all four local migration versions, but the migration folder lacks the core-table bootstrap schema and configured seed file. Full definition-level drift review and a safe baseline remain. |
| 2. Backend integrity & security | **In Progress — containment complete** | Deployed `create-payment` and `confirm-payment` are version 4, require JWTs, and return 503 without changing payment state. Direct public execution of `create_order_with_stock_reservation` is revoked. Local Billplz callback parsing is hardened and unit-tested; real gateway lifecycle and end-to-end security validation remain unshipped. |
| 3. Order & inventory lifecycle | **In Progress** | Existing reservation and atomic confirmation routines exist. No live sale tests were run. Remote product and variant tables currently contain no rows; inventory/order lifecycle acceptance remains unverified. |
| 4. Frontend & backend integration | **In Progress** | Added hash route `/#/admin` and fail-closed Supabase sign-in/admin-role gate. No admin account is provisioned; the page does not expose order/customer data. Public purchasing and checkout remain disabled. |
| 5. Testing & QA | **In Progress** | `npm.cmd run test:payment-security`, `npm.cmd run lint` and `npm.cmd run build` passed on 2026-12-16. Edge runtime integration, authorization, inventory concurrency and end-to-end scenarios remain untested. |
| 6. Production preparation | **Blocked** | No Billplz account credentials, approved production catalog/inventory, admin profile, or selected hosting/domain. Netlify is recommended but not configured. No production application deployment was made in this milestone. |
| 7. Production launch | **Not Started** | Requires all preceding acceptance criteria and explicit approval for live payment processing. |

### Verified Changes This Milestone

- Added `src/pages/AdminAccess.tsx`; added `/#/admin` route selection in `src/App.tsx`.
- Admin access requires server-verified Supabase identity and `public.is_admin() === true`; errors or missing role deny access.
- Re-verified Supabase project `ipnfdutehvbettrjtjio` is `ACTIVE_HEALTHY`. Remote migration history contains `20261216073903`, `20261216074037`, `20261216074209`, and `20261216085048`.
- Re-verified both deployed payment stubs are active version 4 with JWT verification enabled. Their request handlers return 503 and perform no database writes.
- Remote schema inspection returned aggregate row counts only; no customer details or payment records were read. `products`, `product_variants`, and `profiles` currently contain zero rows.
- Hardened local Billplz callback input with a 16 KiB streaming cap, 32-parameter cap and duplicate-name rejection (case-insensitive). Added four isolated security utility tests.
- No remote database records/schema or deployed Edge Functions/configuration were changed during this milestone. Local migration and function source files are versioned here for traceability; they were not applied or deployed as part of this update.

### Checks

- `npm.cmd run lint` — passed (`tsc --noEmit`, exit 0).
- `npm.cmd run build` — passed (Vite 8.3.8, 1732 modules, exit 0).
- `npm.cmd run test:payment-security` — passed (4 tests: HMAC canonicalization, digest comparison, duplicate callback keys and streaming body limit).
- Full Edge Function/runtime integration, browser authorization, database concurrency and Billplz sandbox scenarios — not run; no Billplz account or admin profile is provisioned, and no production orders were used for testing.

### Next Execution Tasks

1. Obtain a schema-only export and complete object-by-object baseline comparison; verify backup/PITR and restore rehearsal before any DDL. Review the broad event-trigger function EXECUTE ACL separately.
2. Finish local Billplz integration hardening and runtime-level tests without deploying or invoking production payments.
3. Provision the initial admin using the Supabase Dashboard invite flow, then verify that only the invited account receives the admin profile role.
4. Add email-verified single-use guest order claims with hashed, expiring claim tokens and authorization tests; keep existing orders unclaimed until proof of email ownership.
5. Load only owner-approved product, variant and stock records from the header-only template before considering checkout enablement.
6. Register Billplz, configure sandbox secrets, then run sandbox payment and callback verification.
7. Confirm the final custom domain, configure Auth redirect allowlists, and deploy only after acceptance checks; obtain separate approval before switching to live payments.

---

## 1. VERIFIED COMMIT HISTORY

All historical milestones below are verified against repository Git logs and cryptographic commit hashes.

| Commit Hash | Date (ISO / Local) | Author | Commit Message | Verified Changes |
|---|---|---|---|---|
| `bfc28c3` | `2026-11-06T20:08:45+08:00` | mancystore | Initial commit | Initialized repository with AI Studio banner README. |
| `0f8c088` | `2026-11-06T20:09:16+08:00` | mancystore | feat: initialize MNC streetwear storefront application | Complete storefront scaffold: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, CartContext, CartDrawer, Pages (Home, Shop, Collections, ProductDetail, About, Cart), SizeGuideModal, and DemonstrationCheckoutModal. |
| `d03d90c` | `2026-11-20T19:33:41+08:00` | aimxnnysr | Fix Vite and esbuild dependency compatibility | Added lockfile (`package-lock.json` v3) fixing Vite 8 and esbuild native platform binaries across development environments. |

---

## 2. MILESTONE PROGRESS TRACKING

### Milestone 1: Application Scaffolding & Design Foundation (Phase 1)
- **Status**: **COMPLETE** (Verified via commit `0f8c088`)
- **Key Deliverables**:
  - React 19 + TypeScript + Vite 8 setup.
  - Tailwind CSS v4 engine integration with custom color palette (`#111111`, `#F5F4F0`, `#9A9A91`).
  - Typography configuration with Google Fonts (`Outfit` display & `Plus Jakarta Sans` body).
  - Centralized responsive navigation header and editorial brand footer.
  - Initial 6-product catalog definition with 3 collection capsules.

### Milestone 2: Build & Tooling Stabilization
- **Status**: **COMPLETE** (Verified via commit `d03d90c`)
- **Key Deliverables**:
  - Generated verified `package-lock.json` with 3894 lockfile entries.
  - Resolved esbuild binary resolution for Windows x64.
  - Verified reproducible zero-error compilation with `npm run build`.

### Milestone 3: Asset Centralization & Fault-Tolerant Rendering
- **Status**: **COMPLETE** (Verified in working tree)
- **Key Deliverables**:
  - Implemented `src/config/assets.ts` with typed metadata (`AssetStatus`, `isOfficialApproved`).
  - Added `<ImageWithFallback />` with pulse loading skeletons and architectural SVG placeholders.
  - Replaced ad-hoc asset paths with Vite `new URL(..., import.meta.url)` to guarantee correct bundle asset hashing.

### Milestone 2.1: Dual-Mode Cart Architecture & Working Tree Stabilization
- **Status**: **COMPLETE & VERIFIED**
- **Key Deliverables**:
  - Added `DEMONSTRATION` mode to `src/config/storefront.config.ts`.
  - Re-enabled interactive `addToCart`, quantity stepper, and LocalStorage persistence in `CartContext.tsx`.
  - Fully implemented itemized `CartDrawer.tsx` and 12-column `Cart.tsx` with free shipping calculations.
  - Restored quantity selector, "Add to Bag" button, feedback state, and mobile bottom action bar in `ProductDetail.tsx`.
  - Restored classic `ShoppingBag` icon with dynamic `totalItems` badge in `Navbar.tsx`.
  - Re-mounted `DemonstrationCheckoutModal.tsx` in `App.tsx`.

### Milestone 2.2: Product Variant & Inventory Linkage
- **Status**: **COMPLETE & VERIFIED**
- **Key Deliverables**:
  - Populated explicit `variants: ProductVariant[]` across all 6 garments in `src/data/products.ts`.
  - Linked size buttons on `ProductDetail.tsx` to dynamic variant SKUs (e.g. `MNC-HD-001-BLK-M`) and stock feedback.
  - Configured disabled and struck-through styling for sold-out sizes (verified on `Form Hoodie – Charcoal` size S).
  - Enforced stock validation in `handleAddToCart`.

### Milestone 2.3: Catalogue Filtering Harmonization
- **Status**: **COMPLETE & VERIFIED**
- **Key Deliverables**:
  - Added `'Shirts'` and `'Long Sleeves'` filter pills with real-time silhouette counts in `ProductGrid.tsx`.
  - Verified empty state handling and filter reset behavior.

### Milestone 2.4: Build & Tooling Cleanliness
- **Status**: **COMPLETE & VERIFIED**
- **Key Deliverables**:
  - Updated `vite.config.ts` line 11 to `path.resolve(import.meta.dirname, '.')`.
  - Achieved **0 warnings and 0 errors** during production Vite builds.

---

## 3. LATEST VERIFIED BUILD & TEST RESULTS

- **Date Verified**: `2026-11-21T22:07:42+08:00`
- **Verification Environment**: Windows 11, Node.js / npm environment, Vite 8.3.8.

### 1. Static Typecheck (`npm run lint` / `tsc --noEmit`)
```text
> react-example@0.0.0 lint
> tsc --noEmit
Exit code: 0 (Zero errors detected)
```

### 2. Production Bundler Build (`npm run build` / `vite build`)
```text
vite v8.3.8 building client environment for production...
transforming...
✓ 1683 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                                 1.36 kB │ gzip:  0.61 kB
dist/assets/essential_tee_black_1793962823796-C5yRsWRt.jpg    565.90 kB
dist/assets/core_hoodie_black_1793962769736-BSVbiz5a.jpg      592.84 kB
dist/assets/everyday_tee_offwhite_1793962811551-Bzb6jk5J.jpg  593.24 kB
dist/assets/neutral_tee_beige_1793962837473-CtuGlmK6.jpg      615.98 kB
dist/assets/form_hoodie_charcoal_1793962797457-BxOqL-hY.jpg   676.64 kB
dist/assets/ash_hoodie_grey_1793962783321-F63B8bpv.jpg        712.98 kB
dist/assets/prototype_lookbook_season_001-DXIII0Cu.jpg        757.25 kB
dist/assets/prototype_hero_editorial-BfW1v_WN.jpg             829.88 kB
dist/assets/prototype_campaign_portrait-BYZB1L-2.jpg          884.37 kB
dist/assets/prototype_fabric_texture_500gsm-BJQE7gvJ.jpg      898.05 kB
dist/assets/index-ColSjEHz.css                                 45.68 kB │ gzip:  8.28 kB
dist/assets/index-Cx3thQlg.js                                 343.89 kB │ gzip: 96.88 kB
✓ built in 931ms
Exit code: 0 (Build successful, 0 warnings, 0 errors)
```

### 3. Static Asset Resolution Check
- All 23 static media files referenced in `src/config/assets.ts` verified present on disk. Zero broken references.
