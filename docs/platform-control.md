# Platform control, account security and automation foundation

For current execution permissions, jobs and provider configuration, see [Automation pilot](automation.md). The sections below document the original foundation and the separate order-event dry runs.

## Founder access

The separate /admin page uses the same same-origin HttpOnly session API. Ordinary registration never grants admin. A verified account can enroll and verify its own TOTP authenticator. The database requires an active private founder role, verified email, AAL2 JWT, matching live session and verified TOTP factor before returning any admin data or recording a decision. No founder row is seeded: at audit time the project's Auth table had zero users. Complete real SMTP and account verification; use the /admin account-security screen to enroll and confirm an authenticator; independently verify the owner's exact account UUID through trusted administrative identity verification before an authorized database administrator inserts a role row. Never assign based on email guessing, signup claims, GitHub identity or a browser-controlled role. Recovery, factor management, sensitive-action recent reauthentication and end-to-end real MFA verification remain release gates.

The integration requirement center stores ten fixed setup requirements with explicit, versioned decisions and audit entries. Approval is only a recorded decision, not an external action or spending authorization. No secrets are accepted in these records. Actual credentials belong in provider consoles or a later audited secret provisioning flow. Read-only merchant directory and aggregate order/AI attempt counts do not expose customer data or invent revenue. The automation pilot adds business-specific grants and a stop switch. Delegated roles and platform billing remain outside scope.

## Business knowledge

One owner-scoped versioned draft and immutable approved revisions per workspace. Up to 30 question/answer entries across hours, location, delivery, returns, payments, services, FAQ and other. Unknown answers can be saved but cannot publish. The owner approves the exact version. Live operational records remain authoritative; no customer or credential data should be entered. The assistant reads only published revisions.

## Automation

The database records selected order events transactionally by original event ID. Manual or assisted dry-run settings are private to each owner. A preview checks current order state and unpaid reservation expiry, never sends messages or changes business data. Owner-recorded payment is not provider verification. Automatic mode is rejected by this preview-only API. Use Automation studio for execution rules. The event ledger begins with new events; no fabricated historical events. All pending phases and release gates are in [master development register](master-development-register.md).

## Verification limitations

Synthetic rolled-back database fixtures and mocked HTTP responses do not establish real email/MFA, physical storage, live AI or messaging provider behavior. The existing quantity migration is archived exactly from database history rather than reapplied. The app retains the deployed payment policy and aligns UI to it; future COD and advance support requires an explicit workflow decision.
