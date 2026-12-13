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
    "current": "Email confirmation, PKCE reset, authenticator verification and session enforcement tested in isolated staging.",
    "exit": "Verify hosted email delivery, reset, founder identity and TOTP. Configure a verified SMTP sender before public signup."
  },
  {
    "id": "P02",
    "title": "Founder platform admin",
    "status": "started",
    "current": "MFA-gated approval decisions, per-business feature access, AI budgets, failed job review and emergency controls.",
    "exit": "Verify hosted founder grant and recovery. Add delegated roles and complete a secret rotation drill."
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
    "current": "Mobile staging verified manual customers, SKU stock, orders, collections, pickup, cancellation and printable summaries.",
    "exit": "Assignments, exceptions, saved views, complete revision/return paths and a supervised merchant pilot."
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
    "current": "Owner-reviewed snapshots, local matching and optional model selection from approved FAQs.",
    "exit": "Measure retrieval accuracy, policy freshness and multilingual coverage."
  },
  {
    "id": "P07",
    "title": "Automation engine and rule builder",
    "status": "started",
    "current": "Production maintenance scheduler and protected health probe. Founder dashboard shows heartbeat and job health after MFA. Unpaid inventory expires for manual and paused workspaces.",
    "exit": "Verify the production alert destination, measure scheduler capacity and complete the supervised pilot."
  },
  {
    "id": "P08",
    "title": "CRM and customer identity",
    "status": "partial",
    "current": "One separate customer identity per channel account and sender, opt-outs and reminder consent.",
    "exit": "Cross-channel verification, correction, export and retention controls."
  },
  {
    "id": "P09",
    "title": "AI agent and testing centre",
    "status": "partial",
    "current": "Constrained local planning, image similarity, FAQ model selection, usage reservations and human handover.",
    "exit": "Evaluate real provider accuracy, privacy terms, rate and budget enforcement."
  },
  {
    "id": "P10",
    "title": "Unified inbox and WhatsApp",
    "status": "partial",
    "current": "Unified inbox with signed WhatsApp ingestion and guarded replies.",
    "exit": "Official account authorization, message policy validation and live delivery testing."
  },
  {
    "id": "P11",
    "title": "Instagram and Gmail",
    "status": "partial",
    "current": "Signed Instagram ingestion, Gmail polling, OAuth refresh and outbound adapters.",
    "exit": "Official consents, token rotation, mailbox scale and live tests."
  },
  {
    "id": "P12",
    "title": "Quotes, bookings and advanced work",
    "status": "partial",
    "current": "Fixed-price SKU quotes with explicit confirmation and single-resource appointments.",
    "exit": "Multi-item custom work, revisions, rescheduling, calendars and larger capacity models."
  },
  {
    "id": "P13",
    "title": "Payments and reconciliation",
    "status": "partial",
    "current": "Full manual collections or Razorpay payment links, signed capture matching and reconciliation exceptions.",
    "exit": "Provider sandbox and live tests, refund workflows and settlement reconciliation."
  },
  {
    "id": "P14",
    "title": "Billing and fulfilment",
    "status": "partial",
    "current": "Opt-in non-tax invoices, manual tracking references and fulfilment notices.",
    "exit": "Accountant approval, statutory documents, courier sync and returns."
  },
  {
    "id": "P15",
    "title": "Reports and SaaS subscriptions",
    "status": "partial",
    "current": "Daily closing snapshots, usage estimates and founder access limits.",
    "exit": "Validate large reports, subscriptions and provider billing against statements."
  },
  {
    "id": "P16",
    "title": "Production hardening and pilot",
    "status": "blocked",
    "current": "Automated/database tests and live health checks; no real merchants.",
    "exit": "Privacy, backup restore, security/load tests, commercial-plan eligibility, support and measured paid pilot."
  }
]);
