# Master development register

Audit baseline: main commit `4c57cf6bd2ce84bd1f0cdc613fddd6b8213795b8`; production healthy, zero real application accounts, workspaces, orders, SKUs, photos or AI attempts at inspection. The applied `20261212093041_product_quantity_controls` migration was absent from Git; its recorded SQL has been archived without reapplying it. Existing full-payment-only/15-minute hold behavior is retained; COD and advance payment policy must be explicitly designed before expansion.

Status meanings: foundation_ready = initial infrastructure only; started = working implementation slice, not complete; partial = prior implementation with missing acceptance gates; blocked = prerequisite/approval missing; not_started = no implementation yet. This register is checked into Git and shown in founder control after authentication. It is not a live automatic project-management integration.

| ID | Phase | Status | Current scope | Exit gate |
|---|---|---|---|---|
| P00 | Infrastructure and deployment | foundation_ready | GitHub, Supabase and Vercel are connected; migration parity restored in this increment. | Separate dev DB, restore drill, protected production releases. |
| P01 | Authentication and onboarding | partial | Email confirmation, PKCE reset, authenticator verification and session enforcement tested in isolated staging. | Verify hosted email delivery, reset, founder identity and TOTP. Configure a verified SMTP sender before public signup. |
| P02 | Founder platform admin | started | MFA-gated approval decisions, per-business feature access, AI budgets, failed job review and emergency controls. | Verify hosted founder grant and recovery. Add delegated roles and complete a secret rotation drill. |
| P03 | Business onboarding and staff | partial | One owner workspace and free-text category. | Workflow-specific onboarding, staff/branch permissions, imports and approval rules. |
| P04 | Owner workspace and inventory | partial | Mobile staging verified manual customers, SKU stock, orders, collections, pickup, cancellation and printable summaries. | Assignments, exceptions, saved views, complete revision/return paths and a supervised merchant pilot. |
| P05 | Advanced catalogue and AI | partial | Product groups, private photo module, restricted AI proposal implementation. | Real photo I/O, field-level provenance, bulk import, approved AI spend and actual inference. |
| P06 | Business Knowledge Base | started | Owner-reviewed snapshots, local matching and optional model selection from approved FAQs. | Measure retrieval accuracy, policy freshness and multilingual coverage. |
| P07 | Automation engine and rule builder | started | Production maintenance scheduler and protected health probe. Founder dashboard shows heartbeat and job health after MFA. Unpaid inventory expires for manual and paused workspaces. | Verify the production alert destination, measure scheduler capacity and complete the supervised pilot. |
| P08 | CRM and customer identity | partial | One separate customer identity per channel account and sender, opt-outs and reminder consent. | Cross-channel verification, correction, export and retention controls. |
| P09 | AI agent and testing centre | partial | Constrained local planning, image similarity, FAQ model selection, usage reservations and human handover. | Evaluate real provider accuracy, privacy terms, rate and budget enforcement. |
| P10 | Unified inbox and WhatsApp | partial | Unified inbox with signed WhatsApp ingestion and guarded replies. | Official account authorization, message policy validation and live delivery testing. |
| P11 | Instagram and Gmail | partial | Signed Instagram ingestion, Gmail polling, OAuth refresh and outbound adapters. | Official consents, token rotation, mailbox scale and live tests. |
| P12 | Quotes, bookings and advanced work | partial | Fixed-price SKU quotes with explicit confirmation and single-resource appointments. | Multi-item custom work, revisions, rescheduling, calendars and larger capacity models. |
| P13 | Payments and reconciliation | partial | Full manual collections or Razorpay payment links, signed capture matching and reconciliation exceptions. | Provider sandbox and live tests, refund workflows and settlement reconciliation. |
| P14 | Billing and fulfilment | partial | Opt-in non-tax invoices, manual tracking references and fulfilment notices. | Accountant approval, statutory documents, courier sync and returns. |
| P15 | Reports and SaaS subscriptions | partial | Daily closing snapshots, usage estimates and founder access limits. | Validate large reports, subscriptions and provider billing against statements. |
| P16 | Production hardening and pilot | blocked | Automated/database tests and live health checks; no real merchants. | Privacy, backup restore, security/load tests, commercial-plan eligibility, support and measured paid pilot. |

No phase is considered production complete solely because source code exists. Integration approval, credential provisioning, live provider tests and commercial release are separate. Review [the pilot runbook](automation.md) for current activation and testing requirements.
