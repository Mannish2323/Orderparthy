# Owner workspace — early access

The owner workspace runs on Node.js, Vercel and Supabase. This guide covers owner-entered orders. See the [automation pilot](automation.md) for chat orders, provider-verified collections and optional integrations.

## Implemented scope

- Email/password registration and sign-in using Supabase Auth; confirmation required for the owner command API. Each verified account has one INR workspace. Any category label can be entered.
- Same-origin Vercel session endpoint; HttpOnly, Secure, SameSite=Lax cookies, no secret/service-role key, no browser token storage. Auth failures and provider messages are sanitized.
- Business tables with RLS reads, no direct authenticated writes, owner-only transactional commands in a non-exposed schema.
- Customer and catalogue creation/editing, paginated search, variant-specific SKU, price and available stock.
- Multi-item manual orders with confirmed customer and product versions, integer paise, atomic stock allocation, immutable line snapshots, unique per-workspace order sequence and retry IDs.
- Independent work stage and owner-recorded collection status; order details, history, exact full manual collections and unpaid unstarted cancellation. Existing partial history remains readable and its complete remainder can be settled. Preparation requires full collection. Preparing/ready cancellation is blocked to avoid restocking consumed material.
- **Print order summary** opens the browser print dialog with the order reference, items, fulfilment details, payment status and totals. Save as PDF from the dialog when a copy is needed. Review the order first so the copy reflects its latest state.
- SKU physical, reserved, paid-allocation, available and sold quantities; minimum/maximum/increment controls, low-stock warnings, cumulative automation allowances, checkout expiry, reasoned stock corrections and an audit ledger. See [product quantity](product-quantity.md) for the exact rules and release migration.
- All-time metrics: accepted non-cancelled value, manual and provider-verified collections, outstanding, open/completed/cancelled counts. Not statutory revenue or verified bank settlement.

## Login and operational prerequisites

Production email delivery, Auth site URL/redirect allowlist, password recovery, anti-abuse/rate-limit configuration and a complete real email-confirmation/browser sign-in test remain release gates. Supabase default SMTP is for authorized organization members, with restricted sending. See [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration). Keep email confirmation enabled. Do not paste credentials into the repository. Do not onboard paying merchants before these and backup/recovery, privacy, commercial-plan eligibility and acceptance checks are complete.

## Verification

SQL regression suites cover owner isolation, catalogue publication, inventory and collection rules in rolled-back synthetic transactions. The local PostgreSQL runner also applies every migration across legacy unpaid/part-paid/paid/fulfilled fixtures and uses two actual sessions for stock, allowance, collection and fulfilment races. HTTP handler and pure calculation tests run in the Vercel build. Full hosted browser email verification, production-scale load and external integrations remain separate gates. See [quantity verification](product-quantity.md#verification-and-rollout) for commands and limits.

## Limitations

Each verified owner has one INR workspace. A fixed-price order uses whole units and a single fulfilment. Accepted lines are immutable. New orders exclude partial collections and COD. Manual payment confirmation is separate from payment provider evidence. Automated refunds and returns, GST invoices and staff permissions remain pending. Use synthetic records on the shared pilot database.

## Catalogue Studio extension

The [advanced catalogue slice](catalogue-studio.md) adds owner-approved product group drafts, metadata revisions, new variant SKUs and stock history. Existing product and order operations remain compatible. See [private product photos](product-media.md) and [catalogue intelligence](catalogue-intelligence.md) for separate storage, consent and provider checks.
