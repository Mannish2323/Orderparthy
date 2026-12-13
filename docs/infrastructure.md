# Infrastructure and development setup

**Scope:** a backend foundation for Orderparthy. The implemented endpoint verifies that the hosted API can reach Supabase and execute a constant database function. The early-access [owner workspace](owner-workspace.md) builds on this foundation. The health endpoint remains a constant connectivity probe.

## Services

| Component | Selection |
| --- | --- |
| Source | [Mannish2323/Orderparthy](https://github.com/Mannish2323/Orderparthy), `main` |
| Database | [Orderparthy on Supabase](https://supabase.com/dashboard/project/xbuuqiqmlrdoitgtccaz) |
| Supabase region | Mumbai, `ap-south-1` |
| Supabase project reference | `xbuuqiqmlrdoitgtccaz` |
| API hosting | Vercel, native Node.js 24 Functions |
| Vercel project | [orderparthy](https://vercel.com/manish63018-3859s-projects/orderparthy) |
| Vercel project ID | `prj_awTydBLeKHQVFYWn3VR92TmO5OON` |
| Function region | Mumbai, `bom1` |
| Live setup page | [orderparthy.vercel.app/status.html](https://orderparthy.vercel.app/status.html) |
| Health endpoint | [GET /api/health](https://orderparthy.vercel.app/api/health) |
| Static output | `public/` |
| Runtime dependencies | Node 24, pg and sharp for the [automation pilot](automation.md) |

Supabase was created in the owner-approved `manish63018-3859's projects` organization on 11 December 2026. Vercel is configured in the owner's corresponding team. The production API-to-database connection has been verified. No business data has been loaded.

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
| `SUPABASE_URL` | Exact HTTPS project API origin | Production and protected pilot |
| `SUPABASE_PUBLISHABLE_KEY` | Enabled modern `sb_publishable_...` key | Production and protected pilot |
| `OP_ENGINE_DATABASE_URL` | Sensitive TLS pooler URL with an environment-specific login | Production and protected pilot, separately scoped |
| `OP_DB_CA` | Supabase root CA for peer verification | Production and protected pilot |
| `OP_LIVE`, `OP_CONNECTIONS` | Set to `false` and `[]` for prelaunch | Production and protected pilot |

The URL and key belong in Vercel environment configuration. The production health RPC needs no database password, secret API key or legacy `service_role` key. A modern publishable key is passed as `apikey`, not as a Bearer JWT. Credentials and configured values must not be committed to GitHub or embedded in the setup page.

The protected `feature/automation-engine` pilot shares the prelaunch Supabase project with the live site. Its accounts, storage, orders and inventory are shared. Use synthetic data only. No other preview or local environment should receive these credentials. Before accepting real customers, move the pilot to an isolated project, revoke the preview worker login on the shared database and retire deployments carrying that login. An unconfigured preview returns 503 from the health endpoint.

On a preview with `OP_ENGINE_DATABASE_URL`, the probe also verifies the TLS worker connection, transaction role, empty workspace scope and job read permission. It returns `worker: connected` on success. A worker failure returns HTTP 503 even if the Data API connects. The check never selects a merchant or runs a job. The public production endpoint checks only the Data API. The production build and protected pilot build also check the database login, TLS connection, restricted role and empty workspace scope before deployment. Both builds require `OP_LIVE=false` and `OP_CONNECTIONS=[]`. Production can use `CRON_SECRET` for internal maintenance. The protected preview that shares the database keeps its scheduler disabled. See the [worker setup](automation.md#database-and-process-configuration).

Use `.env.example` as the template for a gitignored `.env.local` containing your own development values.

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

Verified on 11 December 2026:

| Check | Observed result |
| --- | --- |
| Supabase readiness | `ACTIVE_HEALTHY` |
| Applied migration | `20261211153959_orderparthy_health_probe` |
| Probe privileges | Security invoker; empty search path; `anon` and `authenticated` can execute; no `service_role` execution grant |
| Anonymous-role SQL probe | Returned `{"status":"ok","service":"orderparthy-db"}` |
| Supabase project checks | Security, performance and health checks completed; no issues reported at that time |
| Backend source commit | [`486e593`](https://github.com/Mannish2323/Orderparthy/commit/486e593863b8669bc7433909c4e1b12be820f58d) |
| GitHub source verification | All 29 published file hashes matched the local source |
| Vercel deployment | `dpl_6dARBv1rZU6Dmg5BYVH93QMeFJC8`, `READY`, production, `bom1` |
| Deployment build | Syntax checks passed; 10 endpoint tests passed, 0 failed |
| Public setup page | HTTP 200 |
| Public health endpoint | HTTP 200, `status: ok`, `database: connected`, `Cache-Control: no-store` |
| Environment scope | Both Supabase variables are production-only; the API key uses Vercel's sensitive variable type |
| Browser connection check | The setup-page button displayed `Connected successfully` |
| GitHub account connection | `Mannish2323` connected after owner-approved Vercel identity verification |
| Repository connection | Existing Vercel project linked to `Mannish2323/Orderparthy`, verified in project settings and Vercel's Git deployment context |

The first deployment was uploaded through Vercel's API using the nine runtime/config/test files from the recorded GitHub commit. Vercel's initial Git repository link failed because the account lacked a GitHub Login Connection. The owner approved connecting `Mannish2323`, completed Vercel's email identity verification, and the account connection was added. The existing Vercel project is now linked to `Mannish2323/Orderparthy`; no duplicate project was created.

Updates can now use Vercel's connected Git workflow. The repository's `main` branch is the intended production branch. Check the [deployment history](https://vercel.com/manish63018-3859s-projects/orderparthy/deployments) for the source commit, target environment and build result, and check `/api/health` after a deployment that changes runtime behaviour or configuration. The initial upload above is retained here as setup evidence; later Git deployments have their own deployment IDs. These checks are a point-in-time infrastructure result, not a product release or an availability guarantee.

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
