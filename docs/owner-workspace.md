# Owner workspace — early access

The initial manual product-order workspace is implemented on the existing Node.js/Vercel and Supabase stack with no application runtime dependencies. The PostgreSQL verification runner uses a development-only client. It is not an all-business automation release.

## Implemented scope

- Email/password registration and sign-in using Supabase Auth; confirmation required for the owner command API. One INR workspace per verified account. Any category label can be entered.
- Same-origin Vercel session endpoint; HttpOnly, Secure, SameSite=Lax cookies, no secret/service-role key, no browser token storage. Auth failures and provider messages are sanitized.
- Business tables with RLS reads, no direct authenticated writes, owner-only transactional commands in a non-exposed schema.
- Customer and catalogue creation/editing, paginated search, variant-specific SKU, price and available stock.
- Multi-item manual orders with confirmed customer and product versions, integer paise, atomic stock allocation, immutable line snapshots, unique per-workspace order sequence and retry IDs.
- Independent work stage and owner-recorded collection status; order details, history, exact full manual collections and unpaid unstarted cancellation. Existing partial history remains readable and its complete remainder can be settled. Preparation requires full collection. Preparing/ready cancellation is blocked to avoid restocking consumed material.
- SKU physical, reserved, paid-allocation, available and sold quantities; minimum/maximum/increment controls, low-stock warnings, cumulative automation allowances, checkout expiry, reasoned stock corrections and an audit ledger. See [product quantity](product-quantity.md) for the exact rules and release migration.
- All-time metrics: accepted non-cancelled value, owner-recorded collections, outstanding, open/completed/cancelled counts. Not statutory revenue or verified bank settlement.

## Login and operational prerequisites

Production email delivery, Auth site URL/redirect allowlist, password recovery, anti-abuse/rate-limit configuration and a complete real email-confirmation/browser sign-in test remain release gates. Supabase default SMTP is for authorized organization members, with restricted sending. See [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration). Keep email confirmation enabled. Do not paste credentials into the repository. Do not onboard paying merchants before these and backup/recovery, privacy, commercial-plan eligibility and acceptance checks are complete.

## Verification

SQL regression suites cover owner isolation, catalogue publication, inventory and collection rules in rolled-back synthetic transactions. The local PostgreSQL runner also applies every migration across legacy unpaid/part-paid/paid/fulfilled fixtures and uses two actual sessions for stock, allowance, collection and fulfilment races. HTTP handler and pure calculation tests run in the Vercel build. Full hosted browser email verification, production-scale load and external integrations remain separate gates. See [quantity verification](product-quantity.md#verification-and-rollout) for commands and limits.

## Limitations

One workspace and owner per account, INR, whole-unit product quantity, fixed catalogue prices, one manual full-order fulfilment, no changes to accepted order scope, no new partial collection or COD workflow, no automatic refunds or returns, no tax/discount/issuer setup, no actual online gateway, no staff roles, no external channels, AI, image analysis, appointment or custom quote workflows. A manual collection is not a verified bank payment. Expiry is reconciled on successful commands, not by a background scheduler. No demo data is generated. Real customer records must only be entered after appropriate pilot/privacy approval.

## Catalogue Studio extension

The [advanced catalogue slice](catalogue-studio.md) adds owner-approved product group drafts, metadata revisions, new variant SKUs and stock history. Existing product and order operations remain compatible. The [private product photo gallery](product-media.md) is implemented with separate hosted Storage verification gates. AI imports are not enabled.
