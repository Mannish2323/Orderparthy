# Security

Orderparthy contains product specifications and a minimal infrastructure foundation. The public health endpoint can execute only a constant, read-only database probe using a publishable API key. The merchant application and its security controls are not yet implemented; this setup is not ready to accept customer orders or personal data.

## Reporting a concern

Send security-sensitive findings to the repository owner through a private channel. If GitHub private vulnerability reporting is enabled, use the repository's **Security → Report a vulnerability** option. Do not disclose credentials, payment data, customer records or reproducible cross-merchant access details in a public issue.

A dedicated reporting contact and response policy must be established before a production pilot. No response-time commitment is currently advertised.

## Required design controls

- Isolate merchant records, search results, media, background jobs and document links.
- Authorize consequential actions at execution time, including queued actions.
- Treat customer messages and attachments as untrusted input; they cannot grant permissions or change business rules.
- Keep integration credentials server-side, scoped and revocable.
- Verify external event signatures and handle retries without duplicate financial effects.
- Log privileged changes without exposing secrets or unnecessary customer data.
- Test backup restoration, authorized exports and connection revocation.

These are requirements for the future merchant application, not claims of completed controls. The infrastructure foundation keeps connection configuration out of source control, does not use an elevated database key, and returns no customer data. See [infrastructure](docs/infrastructure.md), [acceptance criteria](docs/acceptance-criteria.md) and [architecture](docs/architecture.md).
