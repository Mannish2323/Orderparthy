# Acceptance criteria

These criteria specify intended release behaviour. They are not executed test results, and no application implementation is claimed by this repository.

Apply each criterion to the capability being released. Use synthetic fixtures before live pilot work. Evidence should identify the build/commit, scenario, observed result and unresolved limitations without exposing customer data or credentials.

## Owner and customer workflow

| ID | Scenario | Required result |
| --- | --- | --- |
| OW-01 | A customer asks about availability or price | An enquiry is recorded; a simple question does not create a falsely confirmed order |
| OW-02 | The owner creates a phone or walk-in order | It uses the same validation and business records as supported channel orders, with a clear manual source |
| OW-03 | An owner opens the work listing | Reference, type, customer, scope, promised date, assignee, stage, money and next action are available; missing data is explicit |
| OW-04 | A user opens a work detail page | Agreed scope, recipients, relevant messages, approvals, execution, payments, documents and issues remain traceable |
| OW-05 | A job has not yet been quoted | The amount shows an unknown/quote-pending position rather than a misleading zero price |
| OW-06 | An enquiry cannot be resolved automatically | It has an assigned next action and an honest customer-facing waiting state |

## Scope, availability and execution

| ID | Scenario | Required result |
| --- | --- | --- |
| WF-01 | A customer accepts a quotation | Acceptance is linked to the exact valid version, identity and evidence; merchant prerequisites are applied separately |
| WF-02 | A customer uses an old reply or payment link | It remains linked to its originating version and is reconciled without silently accepting the current quote |
| WF-03 | Price, scope or a promised date changes | A proposed revision preserves the accepted history and obtains the relevant new approval |
| WF-04 | Two buyers request the final available stock | Capacity is checked and reserved consistently; the same stock cannot be allocated twice |
| WF-05 | Appointments compete for the same resource interval | Confirmations cannot exceed configured capacity; expired holds release their reservation |
| WF-06 | Payment succeeds after the reservation expires | Verified money is retained; availability is rechecked and an assigned exception is created if fulfilment is unavailable |
| WF-07 | Part of an order is fulfilled before cancellation | Completed quantities and history remain intact; only the affected remaining obligations are adjusted |
| WF-08 | Two staff members edit the same record | A stale consequential edit is detected rather than silently overwriting the newer state |

## Money and documents

| ID | Scenario | Required result |
| --- | --- | --- |
| FN-01 | The same provider event is delivered repeatedly | One actual transaction has one intended financial effect; delivery retries do not duplicate collection |
| FN-02 | Provider events arrive in a different order | Current financial state follows verified evidence; a failed attempt does not erase another successful collection |
| FN-03 | A manually recorded collection later appears in an import | The transaction is matched or visibly held for review instead of being counted twice |
| FN-04 | A payment screenshot is received | Extracted details may assist review; the image alone cannot mark a payment verified |
| FN-05 | A payment event has the wrong account, amount or currency | It cannot silently settle the intended obligation; the mismatch becomes reviewable work |
| FN-06 | A COD order is delivered | Delivery, customer collection and courier remittance remain separately represented |
| FN-07 | A refund is retried or multiple refunds are pending | The same intended refund is not duplicated and approved refunds cannot exceed the eligible collected amount |
| FN-08 | A bill is resent or corrected | Resending preserves the issued identity; authorized corrections retain the appropriate history and adjustments |
| FN-09 | Totals include quantities, charges, discounts and taxes | Deterministic arithmetic and explicit rounding produce the same approved result in the summary, owner record and relevant document |
| FN-10 | A billing case is outside supported configuration | Automated issue does not invent treatment; the case goes to the defined review or supported integration path |

## Assistance, channels and authority

| ID | Scenario | Required result |
| --- | --- | --- |
| AI-01 | An image ambiguously matches several catalogue variants | The customer is asked to clarify; the assistant does not silently substitute an item |
| AI-02 | A catalogue/menu image is imported | Extracted prices, units and variants remain draft until merchant approval |
| AI-03 | A custom reference requires feasibility review | A requirements brief is created without an unsupported price, availability or deadline commitment |
| AI-04 | A staff member takes over a conversation | Obsolete queued bot actions are invalidated and ownership is rechecked before sending; trusted payment events continue |
| AI-05 | A customer message attempts to change permissions or access other data | Privileged actions remain constrained by trusted merchant context and current authorization |
| CH-01 | A merchant registers but has not completed channel setup | The assistant is not shown as live; the missing activation step is visible |
| CH-02 | Sending fails or a provider is unavailable | Failed work is retained, assigned and retried/recovered under defined rules; delivery is not falsely reported |
| CH-03 | External availability is stale | The system applies its defined freshness policy and does not represent stale data as a fresh guarantee |

## Reporting, isolation and recovery

| ID | Scenario | Required result |
| --- | --- | --- |
| OP-01 | A dashboard metric is opened | It reconciles to the underlying records with explicit period, timezone and adjustment rules |
| OP-02 | One sale has multiple payments, jobs or shipments | Related records do not multiply sales counts or duplicate revenue |
| OP-03 | Test transactions and illustrative data exist | They are excluded from live merchant reports |
| OP-04 | Merchant or staff permissions are tested | Isolation holds for records, search, media, jobs, caches and document/payment links |
| OP-05 | A bulk operation partially fails | Per-record outcomes are visible and successful actions are not repeated blindly |
| OP-06 | A backup is restored and an export is requested | Usable, authorized records can be recovered/exported with their relevant relationships |
| OP-07 | A merchant disconnects or leaves the platform | New automation stops as configured, connections are revoked and pending obligations/export follow the defined policy |

## Release and commercial evidence

### Product quantity regression gates

The implemented owner-product increment has executable SQL and two-session PostgreSQL checks described in [product quantity](product-quantity.md#verification-and-rollout). Its release gates include:

- Two competing orders cannot allocate the same final unit or automation allowance; a stale form is rejected and can be refreshed.
- Payment converts a hold to a paid allocation without reducing available stock twice; repeated or competing collection requests cannot duplicate money or units sold.
- Dispatch/pickup, cancellation, expiry and stock-adjustment retries apply their quantity effect once.
- Quantity bounds/increments, remaining stock, cumulative allowance and existing allocations are checked by the database, including direct RPC callers.
- Full collection is required before preparation; old partial history survives migration and allows the exact remaining balance.
- Quantity history is merchant-scoped, superseded private commands cannot bypass new rules, and stock corrections cannot reduce physical quantity below existing allocations.
- Legacy accepted orders retain their free balance and receive no invented expiry deadline. Refunds do not imply stock return.

A capability is ready for limited release only after its applicable scenarios have evidence and no known unresolved critical financial, permission or cross-merchant data defect remains. Monitoring and incident response continue after release.

The pilot should also establish whether owners complete routine supported work without continuous founder supervision, whether pre-agreed improvements occur, what recurring support costs, and whether merchants choose paid continuation. Proposed sample sizes and illustrative economics are planning choices, not market evidence.

Use the [roadmap](../ROADMAP.md) to track implementation status. Zero observed critical failures in a small pilot does not prove perfect reliability.
