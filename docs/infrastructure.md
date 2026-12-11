# Infrastructure and development setup

**Scope:** a backend foundation for Orderparthy. The implemented endpoint verifies that the hosted API can reach Supabase and execute a constant database function. Merchant registration, authentication flows, business records, order handling, channel connections, image analysis, billing and payments remain planned.

## Services

| Component | Selection |
| --- | --- |
| Source | [Mannish2323/Orderparthy](https://github.com/Mannish2323/Orderparthy), `main` |
| Database | [Orderparthy on Supabase](https://supabase.com/dashboard/project/xbuuqiqmlrdoitgtccaz) |
| Supabase region | Mumbai, `ap-south-1` |
| Supabase project reference | `xbuuqiqmlrdoitgtccaz` |
| API hosting | Vercel, native Node.js 24 Functions |
| Function region | Mumbai, `bom1` |
| Static output | `public/` |
| Runtime dependencies | None |

Supabase was created in the owner-approved `manish63018-3859's projects` organization on 11 December 2026. Vercel linking and live deployment verification are pending in this initial source commit; the deployment record below will be updated after verification. No business data has been loaded.

## Request flow

1. The setup page requests `GET /api/health` when **Check connection** is clicked.
2. The Vercel function reads its server-side configuration.
3. It calls `POST /rest/v1/rpc/orderparthy_health` on the configured Supabase project using the `apikey` header.
4. Postgres executes `public.orderparthy_health()` as the calling role and returns a constant JSON value. The function reads no tables and writes no records.
5. The API validates the response and returns a minimal status. A configuration error, timeout, failed request or unexpected response produces HTTP 503.

The success response is:

```json
{"status":"ok","service":"orderparthy","database":"connected"}
```

`HEAD` performs the same check without a response body. Other methods return HTTP 405. Responses use `Cache-Control: no-store`; there is no automated polling. The upstream timeout is five seconds and the Vercel function has a ten-second maximum duration.

This proves network, API-key and database-function connectivity at the moment of the check. It does not verify merchant authentication, RLS isolation, migrations for business tables, transactions, storage, backups or any external business integration.

## Environment variables

| Variable | Purpose | Deployment scope |
| --- | --- | --- |
| `SUPABASE_URL` | Exact HTTPS project API origin | Production |
| `SUPABASE_PUBLISHABLE_KEY` | Enabled modern `sb_publishable_...` key | Production |

The URL and key belong in Vercel environment configuration. The code does not need a database password, secret API key or legacy `service_role` key. A modern publishable key is passed as `apikey`, not as a Bearer JWT. Credentials and configured values must not be committed to GitHub or embedded in the setup page.

Preview and local development are intentionally unconfigured until they have a separate non-production database. An unconfigured preview can build and serve the page while its health endpoint returns 503. Never give a pull-request deployment production customer-data access. Use `.env.example` as the template for a gitignored `.env.local` containing your own development values.

The initial validator accepts standard `https://<project>.supabase.co` origins only. A future custom Supabase domain needs an explicit validator change and appropriate tests.

## Local validation

Use Node.js 24:

```sh
npm ci --ignore-scripts
npm run check
npm test
```

Tests use synthetic upstream responses and require no database connection or credentials. They cover successful RPC validation, unavailable or malformed upstream responses, abort/timeout behaviour, invalid configuration, method restrictions and HEAD handling.

The Vercel build repeats the syntax and endpoint checks. Files are served from `public/`; the repository root, tests and SQL files are not the static output directory. JavaScript and styles are local files, compatible with the configured Content Security Policy.

## Database migrations

SQL source is tracked in `supabase/migrations/`. The initial migration creates only `public.orderparthy_health()`. It uses `SECURITY INVOKER`, an empty `search_path`, a constant result and explicit execution grants for `anon` and `authenticated`. It creates no business tables or customer data.

The migration file is generated with the Supabase CLI and its version is aligned with the actual hosted migration history after application. Inspect remote migration history before applying changes to an existing project; do not reapply this setup blindly. Future migrations must introduce merchant isolation, suitable grants and RLS before exposing business tables.

## Deployment record

The initial commit prepares Vercel deployment. The verified Vercel project, stable application URL, health result and checks will be recorded here after provisioning finishes.

## Official implementation references

Checked during setup on 11 December 2026:

- [Vercel Functions](https://vercel.com/docs/functions)
- [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel regions](https://vercel.com/docs/regions)
- [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase database functions and privileges](https://supabase.com/docs/guides/database/functions)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

This setup uses the existing account plans without a plan upgrade. Review current plan eligibility, quotas, backup/recovery requirements and commercial terms before a paid merchant pilot.
