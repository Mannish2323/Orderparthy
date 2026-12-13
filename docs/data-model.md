# Data model

**Status: broader schema proposal with an implemented owner-product slice.** The migrations implement merchant workspaces, customers, SKUs, orders, collections, catalogue revisions, media metadata and inventory history with owner isolation. The broader workflow records below remain design requirements. See [product quantity](product-quantity.md#database-and-api) for the implemented stock schema, command contract and legacy upgrade behavior.

## Record boundaries

| Record | Required meaning |
| --- | --- |
| Workspace, issuer, location | Merchant boundary, billing identity, branches, timezone, currency and configuration |
| User and role | Staff identity and action-level permissions |
| Customer and channel identity | Buyer/contact, verified profile links and communication preferences |
| Conversation and enquiry | Original messages, interpreted request, missing facts, assignee and next action |
| Offering and variant | Product/service, unit, price, media, fulfilment method and required resources |
| Quote version and acceptance | Exact scope, dates, amounts, terms, validity and approval evidence |
| Agreement/order | Accepted commercial obligation and current approved version |
| Reservation | Stock, slot or other resource held, owner, expiry and release rules |
| Job or booking | Workflow-specific execution, assignment, schedule and milestones |
| Fulfilment/deliverable | Pickup, shipment, visit, file or milestone with completion evidence |
| Financial document | Issuer, document kind, issued identity, line snapshots and linked adjustments |
| Payment request and transaction | Intended collection versus verified money movement |
| Allocation, refund, settlement | Money applied to obligations, returned funds and provider/bank transfers |
| Issue and audit event | Complaint/exception and attributable business history |

One agreement can have several shipments, payments and jobs. These relationships must not multiply accepted sales counts. Product plus installation links a sale and a booking. Operational completion, collection position and issue resolution are independently visible.

## Value provenance

Consequential fields need a value, applicable unit/currency, source, confirmation state, update time and editing authority. Distinguish AI-extracted drafts, customer confirmations, merchant approvals and provider-verified facts.

Use stable internal identifiers scoped to a trusted workspace. Scope external transaction identifiers by provider and merchant account. A display name or profile photo cannot establish that two channel identities belong to the same person. Preserve separate buyer, billing and delivery/service recipients.

Unknown is distinct from zero, false, unavailable and unpaid. An unpriced job displays **Quote pending**. A payment screenshot creates review evidence, not a verified collection.

## Amounts, quantities and dates

Use exact decimal arithmetic or currency minor units with explicit rounding. Store quantity units and allow fractional quantities only for supported units. Preserve tax-inclusive/exclusive configuration and the allocation of discounts, charges and adjustments.

Separate event timestamps from effective business dates where required. Report periods use the merchant timezone. Keep the accepted scope, price, recipient, dates and terms as a snapshot so later profile or catalogue edits do not rewrite history.

## Independent state domains

| Domain | Illustrative states |
| --- | --- |
| Enquiry | New, clarification, waiting for customer, waiting for merchant, resolved |
| Quote | Draft, issued, accepted, expired, superseded, declined |
| Agreement | Awaiting acceptance, accepted, change pending, partly completed, completed, cancelled |
| Execution | Preparing, assigned, in progress, ready, shipped, collected, completed |
| Payment request | Created, pending, succeeded, failed, expired |
| Collection | Unpaid, paid, legacy part-paid history, verification pending, refund/credit position |
| Refund | Requested, approved, submitted, completed, failed |
| Issue | Open, assigned, waiting, resolved, reopened |

Implement transitions with evidence and permissions. A failed payment attempt cannot erase a successful collection. Delivered work may still have outstanding money; cancelled work may still have a pending refund.

The current owner-product workflow requires full collection before preparation and excludes new partial/COD workflows. Historical partial and unpaid fulfilled orders remain intact for reconciliation. Inventory independently tracks reserved, committed, fulfilled and released states; financial history does not imply physical stock returned.

## Integrity and reporting

Enforce uniqueness for relevant event receipts, transaction identities and issuer/document series. Prevent competing reservations from exceeding capacity. Match manually recorded collections to later provider imports before creating additional money records. Refund eligibility subtracts previous and pending refunds.

Cancellation/credit adjusts the obligation; refund records returned money. Linked adjustments must not reduce the same balance twice. Issued document resends preserve the original identity; corrections retain history.

Owner listings derive amounts and stages from authoritative records. Reports distinguish booked value, net billed value, verified collections, outstanding balances and settlement. Record period basis, tax treatment, refunds and test-data exclusions. Profit requires sufficient cost data; AI participation alone does not establish incremental revenue.

See [blueprint](blueprint.md) for illustrative calculations and [workflows](workflows.md) for action rules.
