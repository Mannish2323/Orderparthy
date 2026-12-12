export const PHASES=Object.freeze([
  {
    "id": "P00",
    "title": "Infrastructure and deployment",
    "status": "foundation_ready",
    "current": "GitHub, Supabase and Vercel are connected; migration parity restored in this increment.",
    "exit": "Separate dev DB, restore drill, protected production releases."
  },
  {
    "id": "P01",
    "title": "Authentication and onboarding",
    "status": "partial",
    "current": "Email/password and account MFA implementation; founder identity is not yet provisioned.",
    "exit": "Real SMTP, email confirmation, password recovery, MFA browser tests and verified founder assignment."
  },
  {
    "id": "P02",
    "title": "Founder platform admin",
    "status": "started",
    "current": "Private role, MFA/session gate, integration approval records, business directory and audit.",
    "exit": "Secure credential provisioning, feature activation gates, delegated roles and audited support; real founder test."
  },
  {
    "id": "P03",
    "title": "Business onboarding and staff",
    "status": "partial",
    "current": "One owner workspace and free-text category.",
    "exit": "Workflow-specific onboarding, staff/branch permissions, imports and approval rules."
  },
  {
    "id": "P04",
    "title": "Owner workspace and inventory",
    "status": "partial",
    "current": "Manual order, customer and catalogue operations; quantity contract aligned.",
    "exit": "Assignments, exceptions, saved views, complete revision/return paths and real browser test."
  },
  {
    "id": "P05",
    "title": "Advanced catalogue and AI",
    "status": "partial",
    "current": "Product groups, private photo module, restricted AI proposal implementation.",
    "exit": "Real photo I/O, field-level provenance, bulk import, approved AI spend and actual inference."
  },
  {
    "id": "P06",
    "title": "Business Knowledge Base",
    "status": "started",
    "current": "Versioned owner-authored knowledge drafts and approved snapshots.",
    "exit": "Retrieval/evaluation, policy precedence, freshness, source-level provenance and customer-safe access."
  },
  {
    "id": "P07",
    "title": "Automation engine and rule builder",
    "status": "started",
    "current": "Transactional event capture and assisted dry-run rules with stale checks.",
    "exit": "Durable delivery queue/leases, retries, scheduler, dead-letter recovery, approval execution and emergency stops."
  },
  {
    "id": "P08",
    "title": "CRM and customer identity",
    "status": "partial",
    "current": "Owner-managed customer records.",
    "exit": "Verified channel identity links, preferences, consent, retention and correction."
  },
  {
    "id": "P09",
    "title": "AI agent and testing centre",
    "status": "blocked",
    "current": "Catalogue AI pilot remains disabled; no conversation execution.",
    "exit": "Grounded intent/tool evaluation, human handover, cost limits and real provider approval."
  },
  {
    "id": "P10",
    "title": "Unified inbox and WhatsApp",
    "status": "blocked",
    "current": "No messaging connector or webhook receiver.",
    "exit": "Official Meta authorization, signatures, deduplication, permitted replies and delivery tests."
  },
  {
    "id": "P11",
    "title": "Instagram and Gmail",
    "status": "blocked",
    "current": "No channel authorization.",
    "exit": "Official account consent, provider review, token lifecycle, inbox and policy tests."
  },
  {
    "id": "P12",
    "title": "Quotes, bookings and advanced work",
    "status": "not_started",
    "current": "Manual fixed-price product scope only.",
    "exit": "Exact quote revisions, capacity/slot locks, service jobs, projects, wholesale/rentals and independent acceptance tests."
  },
  {
    "id": "P13",
    "title": "Payments and reconciliation",
    "status": "partial",
    "current": "Manual full-payment collection; current backend policy preserved.",
    "exit": "Merchant gateway authorization, signed payment events, refunds, COD/advance configurable policy and reconciliation."
  },
  {
    "id": "P14",
    "title": "Billing and fulfilment",
    "status": "not_started",
    "current": "Manual work stages only; no tax documents or courier integration.",
    "exit": "Invoice/receipt/credit note rules, issuer/tax verification, tracking, partial delivery and after-sales."
  },
  {
    "id": "P15",
    "title": "Reports and SaaS subscriptions",
    "status": "partial",
    "current": "Basic owner metrics and admin aggregate counts.",
    "exit": "Reports from source records, actual usage/cost, plans, subscription billing, platform revenue separation."
  },
  {
    "id": "P16",
    "title": "Production hardening and pilot",
    "status": "blocked",
    "current": "Automated/database tests and live health checks; no real merchants.",
    "exit": "Privacy, backup restore, security/load tests, commercial-plan eligibility, support and measured paid pilot."
  }
]);
