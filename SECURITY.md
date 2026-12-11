# Security

Orderparthy currently contains product specifications and planning documents. There is no deployed application or operational security service in this repository.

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

These are requirements for future implementation, not claims of completed controls. See [acceptance criteria](docs/acceptance-criteria.md) and [architecture](docs/architecture.md).
