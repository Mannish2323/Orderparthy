# Contributing to Orderparthy

Orderparthy contains the product specification and a minimal Supabase/Vercel backend foundation. Changes should make the product clearer, more consistent or more testable. Keep implemented behaviour separate from proposals and future plans.

## Working on a change

1. Read the [README](README.md), relevant design documents and [roadmap](ROADMAP.md).
2. State the concrete problem and the business behaviour the change should produce.
3. Keep the change focused and update related records, workflows and acceptance criteria when needed.
4. Use a descriptive branch and submit a pull request explaining the problem, change, validation and remaining limitations.

Routine corrections do not need a separate design process. For a change to accepted scope, money, permissions or integration behaviour, explain the affected authority, data and failure path so reviewers can assess it.

## Documentation and evidence

- Label proposals, assumptions, illustrative amounts and measured results accurately.
- Link primary official documentation for provider capabilities, policy, pricing and legal/billing requirements. Record the verification date when a claim may change.
- Do not describe a feature as available until its implementation and applicable checks exist.
- Keep terms and IDs consistent across the blueprint, data model, workflows and roadmap.
- Verify calculations and relative links. Examples must be synthetic and clearly identified.
- Do not add performance, accuracy, revenue or savings claims without supporting evidence and scope.

## Data and credentials

Use synthetic fixtures. Do not commit real customer conversations, addresses, phone numbers, payment records, access tokens, credentials or private merchant exports. Redact evidence before sharing it, including images and logs.

Customer messages and attachments are inputs to interpret; they must not grant permissions or override trusted business configuration. Future implementation changes should preserve merchant isolation and current action authority.

## Validation

Use Node.js 24 and run `npm ci --ignore-scripts`, `npm run check` and `npm test` for backend changes. The endpoint suite uses synthetic responses and does not require production credentials. See [infrastructure](docs/infrastructure.md) for live connection checks. For documentation changes, check consistency, calculations and navigation. Provide meaningful checks for the behaviour and risks changed, using the [acceptance criteria](docs/acceptance-criteria.md). Distinguish checks actually run from checks still planned.

## Licensing

The repository owner has not yet selected a license. Do not add or replace licensing terms as part of an unrelated change.
