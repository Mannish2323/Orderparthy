# Architecture

**Status: product architecture proposal with an implemented infrastructure foundation.** Supabase Postgres and native Node.js 24 Vercel Functions are the initial backend choices. The current implementation is limited to a setup page and a read-only database health check. The merchant application and logical components below remain to be implemented. See [infrastructure](infrastructure.md) for the actual setup and its limits.

## Design boundary

Orderparthy is a shared platform with an isolated workspace for each merchant. A merchant can enable several tested workflows: product sales, custom quotations and jobs, or fixed appointments. Industry templates supply relevant terminology and defaults; they cannot activate unfinished capabilities.

The merchant workspace is the main operating surface. Customer assistants, staff actions and provider events update the same underlying business records. Phone and walk-in work must remain first-class inputs.

## Logical components

| Component | Responsibility |
| --- | --- |
| Merchant workspace | Work lists, detail pages, assignments, approvals, exceptions and reports |
| Channel adapters | Authorized accounts, inbound events, outbound messages and delivery results |
| Event queue | Durable receipt, deduplication, retry and visible processing failures |
| AI interpretation | Understand requests, extract draft fields and propose permitted actions using scoped business knowledge |
| Workflow service | Validate authority, current versions, prerequisites and legal state transitions |
| Transactional records | Commit agreements, resource reservations, money allocations and audit events consistently |
| Document service | Generate and preserve versioned quotes and issued financial documents |
| Notification queue | Send updates from committed records; recheck current authority before dispatch |
| Reconciliation jobs | Match provider transactions, recover incomplete operations and flag discrepancies |
| Platform admin | Merchant readiness, connection health, usage, subscription and authorized support |

These are logical boundaries, not a requirement to deploy a separate service for every row.

```mermaid
flowchart TD
    A["Channel event or staff action"] --> B["Trusted merchant context"]
    B --> C["Interpret request using approved records"]
    C --> D{"Action prerequisites satisfied?"}
    D -->|Yes| E["Commit authorized business changes"]
    D -->|No| F["Clarify or assign an exception"]
    E --> G["Owner workspace and notification queue"]
    F --> H["Responsible person and next action"]
```

## Source ownership

For each merchant, select the authoritative source of catalogue, prices, stock by location, calendar capacity, financial issuer and payment verification. A supported external system must expose an appropriate write or reservation mechanism before automatic commitments depend on it.

Every connector declares freshness, retry behaviour, conflict rules and outage handling. Last-write-wins is unsuitable as a generic rule for accepted commitments or money. Stale stock cannot support a fresh availability promise. Merchants remain responsible for recording physical changes such as counter sales, absences, delays and cash receipts.

## Action execution contract

Every consequential operation specifies its actor, current permission, allowed starting state, expected record version, required evidence, idempotency identity, records changed, customer update and recovery path. Check and reserve constrained stock or time together. A successful check followed by an independent reservation leaves a concurrency gap.

Persist outgoing work with committed business changes so a crash cannot lose a required notification. A retry must produce one intended business effect. Provider event identity, financial transaction identity and business-action identity are separate concepts.

Human takeover invalidates obsolete queued assistant actions. Immediately before sending or executing, recheck ownership, permissions and the relevant agreement version. Trusted payment reconciliation continues during chat takeover.

## Isolation and recovery

Merchant boundaries apply to database queries, search, media, caches, queues, credentials and document links. Derive workspace context from trusted account mappings and authenticated sessions. Display references are not access credentials. Customer messages and images cannot alter privileged business settings.

Keep attributable history for accepted terms and money adjustments. Restrict support access by purpose and log it. Test backup restoration and authorized export. During an incident, identify affected work, pause unsafe actions, preserve evidence, assign recovery and reconcile before resuming. Availability and recovery objectives will be chosen after measurement; this design makes no uptime guarantee.

See [data model](data-model.md), [workflows](workflows.md) and [acceptance criteria](acceptance-criteria.md).
