# Orderparthy

**Customer conversations, confirmed work, and business operations in one owner workspace.**

Orderparthy is a business automation platform that connects customer enquiries with the work a merchant must actually complete. The planned experience combines WhatsApp, Instagram and Gmail communication with structured orders, quotations, bookings, payments, billing, fulfilment and support.

**Branch status** — [Automation pilot and setup](docs/automation.md). The owner workspace now includes rules, an inbox, assisted approvals, automatic actions, reporting and founder access controls. Provider adapters require separate authorization and test accounts. Nothing in this branch establishes production or commercial readiness.

**Inventory** — [SKU limits, stock history, holds and database tests](docs/product-quantity.md)

**Next steps** — [Pending work, launch sequence and customer flows (Hinglish)](docs/pending-flow.md)

**Hinglish mein:** Business owner apna catalogue, rules aur channels connect karega. Customer ki enquiry se order, booking ya job banegi; owner ko har kaam ki confirmed details, payment position, responsible person aur next action ek jagah milega.

## The product

Orderparthy has three planned experiences:

| Experience | Purpose |
| --- | --- |
| Customer assistant | Answer from approved business information, understand images, collect missing details and help customers complete a supported request |
| Merchant workspace | Give owners and staff a complete view of accepted work, customers, resources, money, documents and outstanding actions |
| Platform administration | Manage merchant onboarding, connected accounts, subscriptions, usage, failures and authorized support |

The owner workspace is central. Every order, booking or job should expose its reference, customer, scope, promised date, assigned person, operational stage, payment position and next action. Its detail page should retain the relevant conversation, approvals, execution history, financial documents and issues.

## Implemented foundation

- A native Node.js 24 Vercel Function at `/api/health` checks Supabase through a read-only database function.
- A setup page reports the result of a manual connection check.
- The API handles missing configuration, unavailable dependencies, invalid responses and request timeouts without exposing credentials.
- The repository contains a versioned SQL migration, automated endpoint tests and deployment configuration for Mumbai.

[Open the live setup page](https://orderparthy.vercel.app) or [check the API](https://orderparthy.vercel.app/api/health). See [infrastructure and development setup](docs/infrastructure.md) for configured services, environment variables and verification. A successful health check confirms this connection only; it does not establish that ordering, billing, authentication or messaging has been implemented.

## Product scope and longer-term work

- Guided business onboarding and merchant-approved catalogue/menu imports.
- Official channel connections for WhatsApp, Instagram and Gmail, enabled only when their requirements are met.
- A shared enquiry inbox, customer records and a clear human handover path.
- Image-assisted product matching, requirements extraction and support evidence.
- Orders with variants, quantity/unit, availability and fulfilment tracking.
- Versioned quotations, custom-work approvals and advance/balance collection.
- Appointments with resource availability, reservations and rescheduling rules.
- Supported online payments, COD, cash and verified manual collections.
- Appropriate billing documents, payment reconciliation, refunds and audit history.
- Reports calculated from business records, with booked value, collections, outstanding amounts and settlements shown separately.

## Business coverage

Business categories choose useful defaults; tested workflows determine what can be automated. A category label never turns an unfinished capability into an available feature.

| Workflow | Illustrative businesses | Key requirements |
| --- | --- | --- |
| Fixed-price product sale | Clothing sellers, food stalls, candle sellers, art-print shops | Variants, availability, acceptance, payment and fulfilment |
| Quotation and custom work | Professional artists, studios, printers, custom-gift makers | Brief, exact quote version, approval, advance, revisions and delivery |
| Fixed appointment | Supported service providers | Duration, resources, slot hold, confirmation and completion |
| Later capabilities | Rental businesses, recurring services, complex projects and wholesale | Separate records, rules and release gates |

One merchant can eventually combine supported workflows. Art is not restricted to students, and the platform is intended for both solo owners and teams.

## Product principles

1. **Approved facts:** distinguish AI-extracted, customer-confirmed, merchant-approved and provider-verified information.
2. **Controlled actions:** validate permission, current state, availability and approval before changing business records.
3. **Traceable commitments:** preserve agreed scope, prices, dates and the exact accepted version.
4. **Accurate money:** calculate amounts deterministically; verify collections independently of payment screenshots.
5. **Visible exceptions:** give unresolved work an owner, status and next action.
6. **Merchant separation:** restrict records, attachments, searches and actions to the authorized business and staff.

## Start reading

| Document | Contents |
| --- | --- |
| [Product blueprint](docs/blueprint.md) | Complete product and operating specification |
| [Architecture](docs/architecture.md) | Components, trusted data flow and source ownership |
| [Data model](docs/data-model.md) | Business records, relationships and correctness rules |
| [Workflows](docs/workflows.md) | Customer and owner journeys, states and consequential actions |
| [Integrations](docs/integrations.md) | Channel, payment and billing dependencies with official references |
| [Acceptance criteria](docs/acceptance-criteria.md) | Observable behaviour required before release |
| [Roadmap](ROADMAP.md) | Sequenced implementation and validation milestones |
| [Repository metadata](docs/repository-settings.md) | GitHub About, topics and initial repository settings |
| [Infrastructure](docs/infrastructure.md) | Supabase, Vercel, local validation and deployment setup |

## Current decisions

India, INR and Asia/Kolkata reporting are initial planning assumptions. The initial infrastructure uses Supabase Postgres in Mumbai and Node.js 24 on Vercel. The merchant application framework, channel and payment providers, first pilot workflow, delivery budget and final commercial pricing remain to be selected. Provider terms and rates must be checked when an integration is implemented or a paid plan is published.

Contributions should follow [CONTRIBUTING.md](CONTRIBUTING.md). Licensing has not yet been selected.

## Early-access owner workspace

[Open Orderparthy](https://orderparthy.vercel.app). The original owner-managed order workspace is preserved. Read [original scope, verification and limitations](docs/owner-workspace.md). The infrastructure page remains available at [/status.html](https://orderparthy.vercel.app/status.html). Provider activation is controlled separately. Email-confirmation delivery and a complete real sign-in test remain release gates.

## Catalogue Studio

The owner-reviewed [Catalogue Studio](docs/catalogue-studio.md) adds product groups, draft/revision publication, flexible specifications, FAQs, variant SKUs and stock balance history. Private photos can be indexed for local matching.

## Private product photos

Catalogue Studio includes an owner-only photo library. See [scope and release gates](docs/product-media.md). AI image analysis is not enabled.

## Catalogue Intelligence

[Owner review and restricted AI pilot](docs/catalogue-intelligence.md): rule-based readiness and an opt-in AI photo suggestion workflow. Live inference remains disabled until pilot activation and spending/privacy gates are approved.

## Platform control and automation foundation

See [account access and recovery](docs/account-security.md), [master development register](docs/master-development-register.md) and [platform control](docs/platform-control.md). The separate `/admin` workspace requires a manually provisioned founder role and verified MFA session. Owner-approved facts and transaction events now feed the [automation engine](docs/automation.md). Live integrations remain disabled by default.
