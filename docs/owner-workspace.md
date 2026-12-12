# Owner workspace — early access

The initial manual product-order workspace is implemented on the existing dependency-free Node.js/Vercel and Supabase stack. It is not an all-business automation release.

## Implemented scope
- Email/password registration and sign-in using Supabase Auth; confirmation required for the owner command API. One INR workspace per verified account. Any category label can be entered.
- Same-origin Vercel session endpoint; HttpOnly, Secure, SameSite=Lax cookies, no secret/service-role key, no browser token storage. Auth failures and provider messages are sanitized.
- Seven business tables with RLS reads, no direct authenticated writes, owner-only transactional commands in a non-exposed schema.
- Customer and catalogue creation/editing, paginated search, variant-specific SKU, price and available stock.
- Multi-item manual orders with confirmed customer and product versions, integer paise, atomic stock allocation, immutable line snapshots, unique per-workspace order sequence and retry IDs.
- Independent work stage and owner-recorded collection status; order details, history, partial manual collections and unpaid unstarted cancellation. Preparing/ready cancellation is intentionally blocked to avoid restocking consumed material.
- All-time metrics: accepted non-cancelled value, owner-recorded collections, outstanding, open/completed/cancelled counts. Not statutory revenue or verified bank settlement.

## Login and operational prerequisites
Production email delivery, Auth site URL/redirect allowlist, password recovery, anti-abuse/rate-limit configuration and a complete real email-confirmation/browser sign-in test remain release gates. Supabase default SMTP is for authorized organization members, with restricted sending. See [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration). Keep email confirmation enabled. Do not paste credentials into the repository. Do not onboard paying merchants before these and backup/recovery, privacy, commercial-plan eligibility and acceptance checks are complete.

## Verification
Database assertions executed with two synthetic authenticated owners inside a rolled-back transaction: workspace creation, exact totals, duplicate orders and collections, stock allocation, oversell/overpayment rejection, paid cancellation rejection, unpaid cancellation restoration, report reconciliation, and cross-tenant read/command rejection. No test customers or orders should remain. HTTP handler and pure workspace calculation tests run in the Vercel build. Full browser email verification, concurrent stress/load and broader workflow testing remain pending.

## Limitations
One workspace and owner per account, INR, integer product quantity, fixed catalogue prices, one manual full-order fulfilment, no changes to accepted order scope, no automatic refunds or returns, no tax/discount/issuer setup, no actual online gateway, no staff roles, no external channels, AI, image analysis, appointment or custom quote workflows. A manual collection is not a verified bank payment. No demo data is generated. Real customer records must only be entered after appropriate pilot/privacy approval.

## Catalogue Studio extension

The [advanced catalogue slice](catalogue-studio.md) adds owner-approved product group drafts, metadata revisions, new variant SKUs and stock history. Existing product and order operations remain compatible. Images and AI imports are not enabled.

## Current quantity contract (supersedes older collection/stock descriptions)

The already-applied quantity-controls migration has been restored to repository history. New fixed-price orders reserve physical stock for 15 minutes and require full outstanding owner-recorded collection before preparation; new COD and partial collections are not accepted by the current backend. Holds expire on subsequent owner operations, not via a background scheduler. Physical, reserved, committed, available, sold and automation-allowance quantities are separate. Existing order snapshots are not rewritten. Configurable payment policies and provider reconciliation are later phases.
