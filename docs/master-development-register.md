# Master development register

Audit baseline: main commit `4c57cf6bd2ce84bd1f0cdc613fddd6b8213795b8`; production healthy, zero real application accounts, workspaces, orders, SKUs, photos or AI attempts at inspection. The applied `20261212093041_product_quantity_controls` migration was absent from Git; its recorded SQL has been archived without reapplying it. Existing full-payment-only/15-minute hold behavior is retained; COD and advance payment policy must be explicitly designed before expansion.

Status meanings: foundation_ready = initial infrastructure only; started = working implementation slice, not complete; partial = prior implementation with missing acceptance gates; blocked = prerequisite/approval missing; not_started = no implementation yet. This register is checked into Git and shown in founder control after authentication. It is not a live automatic project-management integration.

| ID | Phase | Status | Current scope | Exit gate |
|---|---|---|---|---|
| P00 | Infrastructure and deployment | foundation_ready | GitHub, Supabase and Vercel are connected; migration parity restored in this increment. | Separate dev DB, restore drill, protected production releases. |
| P01 | Authentication and onboarding | partial | Email/password and account MFA implementation; founder identity is not yet provisioned. | Real SMTP, email confirmation, password recovery, MFA browser tests and verified founder assignment. |
| P02 | Founder platform admin | started | Private role, MFA/session gate, integration approval records, business directory and audit. | Secure credential provisioning, feature activation gates, delegated roles and audited support; real founder test. |
| P03 | Business onboarding and staff | partial | One owner workspace and free-text category. | Workflow-specific onboarding, staff/branch permissions, imports and approval rules. |
| P04 | Owner workspace and inventory | partial | Manual order, customer and catalogue operations; quantity contract aligned. | Assignments, exceptions, saved views, complete revision/return paths and real browser test. |
| P05 | Advanced catalogue and AI | partial | Product groups, private photo module, restricted AI proposal implementation. | Real photo I/O, field-level provenance, bulk import, approved AI spend and actual inference. |
| P06 | Business Knowledge Base | started | Versioned owner-authored knowledge drafts and approved snapshots. | Retrieval/evaluation, policy precedence, freshness, source-level provenance and customer-safe access. |
| P07 | Automation engine and rule builder | started | Transactional event capture and assisted dry-run rules with stale checks. | Durable delivery queue/leases, retries, scheduler, dead-letter recovery, approval execution and emergency stops. |
| P08 | CRM and customer identity | partial | Owner-managed customer records. | Verified channel identity links, preferences, consent, retention and correction. |
| P09 | AI agent and testing centre | blocked | Catalogue AI pilot remains disabled; no conversation execution. | Grounded intent/tool evaluation, human handover, cost limits and real provider approval. |
| P10 | Unified inbox and WhatsApp | blocked | No messaging connector or webhook receiver. | Official Meta authorization, signatures, deduplication, permitted replies and delivery tests. |
| P11 | Instagram and Gmail | blocked | No channel authorization. | Official account consent, provider review, token lifecycle, inbox and policy tests. |
| P12 | Quotes, bookings and advanced work | not_started | Manual fixed-price product scope only. | Exact quote revisions, capacity/slot locks, service jobs, projects, wholesale/rentals and independent acceptance tests. |
| P13 | Payments and reconciliation | partial | Manual full-payment collection; current backend policy preserved. | Merchant gateway authorization, signed payment events, refunds, COD/advance configurable policy and reconciliation. |
| P14 | Billing and fulfilment | not_started | Manual work stages only; no tax documents or courier integration. | Invoice/receipt/credit note rules, issuer/tax verification, tracking, partial delivery and after-sales. |
| P15 | Reports and SaaS subscriptions | partial | Basic owner metrics and admin aggregate counts. | Reports from source records, actual usage/cost, plans, subscription billing, platform revenue separation. |
| P16 | Production hardening and pilot | blocked | Automated/database tests and live health checks; no real merchants. | Privacy, backup restore, security/load tests, commercial-plan eligibility, support and measured paid pilot. |

No phase is considered production complete solely because source code exists. Integration approval, credential provisioning, live provider tests and commercial release are separate. First work sequence: resolve current contract, establish founder/account controls, verify knowledge publication, capture and preview events, then build reliable worker/scheduler and first officially authorized customer channel.
