# Workflows

See [Product quantity](product-quantity.md) for the implemented fixed-price order flow. It requires a full collection before preparation. Booking and bespoke service policies are separate design decisions.

**Status: proposed behaviour.** Each capability requires its own end-to-end acceptance gate before being enabled for a merchant. Broad industry coverage is the product direction; current availability must be stated separately.

## Shared owner workspace

The default work list shows reference/type, customer/source, agreed scope, promised date or slot, assignee/location, operational stage, total/verified received/balance, attention flags, next action and last update. Saved views prioritize new work, acceptance, customer approvals, payment verification, today's work, ready items, overdue commitments and issues.

The detail page connects messages, private notes, recipients, approved versions, reservations, execution, money, documents and history. Owners can clarify, quote, accept/decline, assign, propose revisions, record partial progress and resolve exceptions. Phone and walk-in entries use the same records.

## Product sale

1. Understand the enquiry and confirm the exact item, variant and quantity.
2. Check approved price and current authoritative availability.
3. Collect only relevant delivery/pickup and billing information.
4. Present a final summary and obtain required customer approval.
5. Reserve stock and apply merchant acceptance/payment prerequisites.
6. Process supported online payment, COD or pickup payment.
7. Prepare/pack, issue the applicable document and fulfil the order.
8. Record completion evidence and handle linked after-sales requests.

Food preparation can begin with explicit owner acceptance and a kitchen queue. Automatic timing promises require tested capacity logic. Clothing requires exact size/colour confirmation; professional artists may use this same flow for ready prints.

## Custom quotation and work

Collect a brief/reference, obtain merchant feasibility and capacity confirmation, issue a versioned quote, capture acceptance of that exact version, collect any agreed advance, assign work, share proofs, follow the agreed revision process, obtain final approval and complete balance/delivery obligations.

A reference image can help draft requirements. It cannot establish material, feasibility, price or delivery date. Scope changes create a proposed revision; the original agreement and completed work remain intact.

## Fixed appointment

Select service/duration and required staff/resources, check availability, hold the slot temporarily, confirm details and terms, apply any acceptance/deposit prerequisite, then confirm the booking. Support reminders, rescheduling, absence, no-show and completion rules.

Detect interval conflicts and capacity limits. Complex technician dispatch, rentals and recurring entitlements require dedicated capabilities. A category label cannot substitute for those rules.

## Important exception paths

| Event | Required outcome |
| --- | --- |
| Old quote reply or payment link | Link to its original version; review validity and differences before new commitments |
| Payment after reservation expiry | Record verified money, recheck capacity and assign a resolution if unavailable |
| Partial fulfilment then cancellation | Preserve completed quantities; adjust only authorized outstanding obligations |
| Duplicate event or retry | One intended business effect, with visible processing history |
| Human takeover | Invalidate obsolete queued replies and recheck authority before execution |
| Staff edits stale data | Detect conflict and require current-state review for consequential changes |
| Provider outage | Show stale/unknown position and assign recovery instead of making an unsupported promise |

Every unresolved enquiry or exception has a responsible person, next action and customer-facing expectation. Acknowledged, answered, sent, delivered and resolved are different outcomes.

## Image handling and billing

Catalogue/menu extraction remains a draft until merchant approval. Product matches require exact variant confirmation. Address extraction requires customer confirmation. Damage photos attach to the affected order/issue. Payment screenshots remain review evidence until independently verified.

Quote, confirmation, invoice/bill and payment receipt are distinct documents. Document issue timing follows the applicable supply rules and configured issuer; it cannot universally depend on payment success. COD separates amount due, collection confirmation and courier remittance. Merchant sales funds and platform subscription charges remain separate.

See [acceptance criteria](acceptance-criteria.md) before enabling any workflow.
