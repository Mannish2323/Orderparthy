# Orderparthy roadmap

The [automation pilot](docs/automation.md) extends the earlier manual workspace. See the [development register](docs/master-development-register.md) for implementation status and remaining release gates. The sections below describe the original delivery sequence.

The first release should complete one supported transaction cycle. Further channels and workflows have independent acceptance gates. The product vision remains broad business coverage.

## 0. Infrastructure foundation

- [x] Create the Orderparthy Supabase project in Mumbai.
- [x] Add a versioned, read-only database health function with restricted execution grants.
- [x] Implement the Node.js health endpoint, error handling and automated tests.
- [x] Add a setup page and Vercel configuration for Mumbai.
- [x] Create the Vercel project and configure production-only Supabase connection values.
- [x] Deploy the backend and verify the live database connection.
- [x] Complete Vercel's GitHub identity verification and link `Mannish2323/Orderparthy` to the existing project.

The deployment record is maintained in [infrastructure](docs/infrastructure.md). These steps do not complete merchant sign-in, workspace isolation or business workflows.

## 1. Confirm the first complete workflow

- [ ] Observe real merchant work from enquiry through completion and after-sales.
- [ ] Select the first pilot workflow and state its supported actions and exclusions.
- [ ] Identify the authoritative sources for catalogue, prices, stock/calendar, collections and billing.
- [ ] Define merchant/staff roles, customer approval evidence and exception ownership.
- [ ] Select the initial channel and payment route using the [integration requirements](docs/integrations.md).
- [ ] Record baseline administrative effort, corrections, missed handoffs and payment mismatches.
- [ ] Choose an implementation stack and record the reasons and material tradeoffs.

**Exit condition:** one scoped end-to-end workflow can be explained using agreed records, permissions, transitions and recovery paths.

## 2. Build the owner workspace and reliable records

- [ ] Create separate merchant workspaces and action-based staff permissions.
- [ ] Implement customer records without unsafe cross-channel identity merging.
- [ ] Build catalogue/service entry and merchant-approved import review.
- [ ] Build the work listing, saved views, filters and next-action assignment.
- [ ] Build the complete detail page: scope, customer/recipients, approvals, execution, money, documents and history.
- [ ] Support manual phone and walk-in entries in the same workflow.
- [ ] Represent unknown values separately from zero, unavailable or unpaid.
- [ ] Preserve accepted versions and detect conflicting edits.

**Exit condition:** an owner can manage the selected workflow with correct records and useful manual actions before conversational automation is introduced.

## 3. Connect the first official channel

- [ ] Implement merchant authorization and visible connection-readiness states.
- [ ] Receive events through the correct merchant account mapping.
- [ ] Handle duplicate events, retries and failed delivery without duplicate business effects.
- [ ] Store conversations and enquiries without treating every question as an order.
- [ ] Implement permitted replies, relevant consent/preferences and channel-specific restrictions.
- [ ] Add human takeover and invalidate obsolete queued assistant replies.
- [ ] Complete a test transaction with test data excluded from live reporting.

**Exit condition:** customer requests and authorized responses work through the merchant's connected identity, with visible failures and recovery work.

## 4. Complete money, documents and fulfilment

- [ ] Implement exact amounts, units, currency and rounding rules.
- [ ] Reserve the relevant stock or time capacity without over-allocation.
- [ ] Link payment requests to the correct accepted agreement/version.
- [ ] Verify provider events and reconcile duplicate, late and manually recorded payments.
- [ ] Support the selected online/COD/cash collection modes with clear evidence and authority.
- [ ] Separate customer collection, outstanding amount, refund and provider settlement.
- [ ] Generate the appropriate supported document with a stable issuer/series identity.
- [ ] Handle partial fulfilment, cancellation, adjustments and refund retries.
- [ ] Complete fulfilment and after-sales with attributable records.

**Exit condition:** the selected workflow completes from customer acceptance to operational completion and correct financial position, including representative exceptions.

## 5. Add grounded assistance and image handling

- [ ] Answer from merchant-approved information and current permitted records.
- [ ] Collect only the missing details needed for the selected request.
- [ ] Show the final summary and record the relevant confirmation.
- [ ] Extract menu/catalogue values as drafts for merchant review.
- [ ] Match product images to likely catalogue entries and confirm the exact variant.
- [ ] Convert custom references into a brief for feasibility and quotation review.
- [ ] Attach damage evidence to the relevant support case.
- [ ] Keep screenshot extraction separate from payment verification.
- [ ] Route ambiguity, unsupported requests and unavailable authority to assigned follow-up.

**Exit condition:** assistance improves a working business workflow while preserving the same data, approval and financial controls.

## 6. Run a measured paid pilot

- [ ] Define the pilot scope, support coverage, agreed success criteria and commercial terms.
- [ ] Measure activation, task completion, repeat use and the merchant's natural work cycle.
- [ ] Compare administrative effort, corrections and handoffs with the baseline.
- [ ] Record actual channel, AI, infrastructure, onboarding and recurring support costs.
- [ ] Confirm reports reconcile to underlying records and distinguish merchant sales from platform revenue.
- [ ] Test backup restoration, authorized export and merchant offboarding.
- [ ] Resolve critical money, permission and merchant-isolation defects before release.
- [ ] Evaluate paid continuation and contribution after attributable service costs.

**Exit condition:** participating owners use the supported workflow with measurable value, manageable support and no known unresolved critical correctness defects. A small pilot does not establish perfect reliability or market-wide demand.

## 7. Expand capabilities independently

- [ ] Enable remaining channels after their own authorization and integration gates.
- [ ] Complete quotation/custom-work and fixed-appointment tracks when not already covered.
- [ ] Add category templates over implemented capabilities.
- [ ] Test combined sale-and-service workflows explicitly.
- [ ] Evaluate advanced projects, onsite service, wholesale credit, rentals and recurring services as separate capability work.
- [ ] Expand locations, issuer rules, currencies or countries only after their data and operating requirements are supported.

**Exit condition:** each advertised capability has implemented behaviour, evidence and a defined operating owner. Expansion does not rely on unrelated custom builds for every merchant.

See [acceptance criteria](docs/acceptance-criteria.md) for the release evidence expected at each applicable stage.

## Current implementation note

The [owner workspace](docs/owner-workspace.md) now provides the first manual product-order slice. Do not mark Phase 2 complete: staff roles, imports, full revision workflows, documents, assignments and real browser authentication verification remain outstanding.

### Advanced catalogue increment

- [x] Add group-level draft and published metadata, versioned approval, flexible specification/FAQ templates, new variant SKU publication and inventory balance history.
- [ ] Private multi-image storage and validation; reviewed bulk imports.
- [ ] AI extraction with provenance, knowledge search, customer image matching and live channels.

See [Catalogue Studio](docs/catalogue-studio.md). This is an additive Phase 2 increment; it does not complete Phase 2 or any later phase.

### Private media increment

- [x] Private JPEG storage bucket, owner-scoped reservations, file-size/type controls and gallery implementation.
- [ ] Real authenticated browser/Storage object I/O and isolation tests; orphan cleanup monitoring.
- [ ] AI image analysis, approved image provenance, customer image matching and bulk imports.

See [Private product photos](docs/product-media.md).

### Quantity and controlled-sales increment

- [x] Separate physical, reserved, paid-allocation, available and sold quantities per merchant SKU.
- [x] Enforce per-order minimum, maximum and increments, optional cumulative automation allowance, stock corrections and quantity audit history.
- [x] Add 15-minute checkout holds with transactional expiry reconciliation, full owner-recorded collection before preparation, and exactly-once dispatch allocation.
- [x] Preserve legacy available stock and collection history; test migration upgrades and real two-session stock/payment races on local PostgreSQL.
- [x] Apply the quantity migration to the prelaunch database.
- [ ] Verify stock adjustments, holds and full collections through a confirmed owner account before release.
- [ ] Connect a constrained automation worker, official channels and verified payment webhooks; reconcile late external payments and run production-load checks.

See [product quantity](docs/product-quantity.md). Selecting the automation allowance in an owner-entered order does not connect a bot. New partial collections and COD are outside the current full-payment workflow; legacy history is retained.

### Catalogue intelligence increment

- [x] Rule-based catalogue readiness, opt-in photo proposal API, response validation, owner selection and editable draft handoff.
- [x] Durable pilot allowlist and usage-attempt controls.
- [ ] Configure approved Gateway budget and pilot activation, verify actual model request and end-to-end flow.
- [ ] Field-level provenance, multiple photo analysis, reviewed bulk import, knowledge base and customer image matching.

## Master pending-phase register

[All remaining work and exit gates](docs/master-development-register.md). The current increment starts platform control, versioned business knowledge and transactional automation-event previews. It does not complete live automation, authentication, or commercial readiness.
