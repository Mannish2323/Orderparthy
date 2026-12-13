# Platform control, account security and automation foundation

For current execution permissions, jobs and provider configuration, see [Automation pilot](automation.md). The sections below document the original foundation and the separate order-event dry runs.

## Founder access

See [account access and founder operations](account-security.md) for email, password reset, backup authenticators and the operator-only role procedure. The separate `/admin` page uses the same HttpOnly session API as the owner workspace. The database checks a live AAL2 session, a verified TOTP factor and an active private role. Founder decisions and automation controls require a recent TOTP check. Signup never grants founder access.

The integration requirement center stores ten fixed setup requirements with explicit, versioned decisions and audit entries. Approval is only a recorded decision, not an external action or spending authorization. No secrets are accepted in these records. Actual credentials belong in provider consoles or a later audited secret provisioning flow. Read-only merchant directory and aggregate order/AI attempt counts do not expose customer data or invent revenue. The automation pilot adds business-specific grants and a stop switch. Delegated roles and platform billing remain outside scope.

## Business knowledge

One owner-scoped versioned draft and immutable approved revisions per workspace. Up to 30 question/answer entries across hours, location, delivery, returns, payments, services, FAQ and other. Unknown answers can be saved but cannot publish. The owner approves the exact version. Live operational records remain authoritative; no customer or credential data should be entered. The assistant reads only published revisions.

## Automation

The database records selected order events transactionally by original event ID. Manual or assisted dry-run settings are private to each owner. A preview checks current order state and unpaid reservation expiry, never sends messages or changes business data. Owner-recorded payment is not provider verification. Automatic mode is rejected by this preview-only API. Use Automation studio for execution rules. The event ledger begins with new events; no fabricated historical events. All pending phases and release gates are in [master development register](master-development-register.md).

## Verification limitations

Synthetic rolled-back database fixtures and mocked HTTP responses do not establish real email/MFA, physical storage, live AI or messaging provider behavior. The existing quantity migration is archived exactly from database history rather than reapplied. The app retains the deployed payment policy and aligns UI to it; future COD and advance support requires an explicit workflow decision.
