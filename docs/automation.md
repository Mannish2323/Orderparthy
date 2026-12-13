# Orderparthy automation pilot

This branch extends the existing Node 24, Supabase and Vercel workspace. Production activation is separate. An empty installation starts in manual mode with no founder grants, channel consent, external credentials or AI budget. The older order event previews remain available from **Automation → Activity**.

The protected pilot preview shares the live site’s prelaunch database. Use synthetic data only. See [the shared pilot limits](infrastructure.md#environment-variables) before deploying or testing.

## Try it safely

1. Install Node 24 and use `npm ci --ignore-scripts`, `npm run build` and `npm test`. Sharp needs the optional native binaries for the target platform.
2. On a separate development Supabase project, install the migrations in ascending order. Check the migration history before applying anything to an existing project. The `20261212190322_automation_engine` migration updates the installed quantity command in place and fails on unexpected source changes. Back up before a release. Use the local integration tests below on a disposable database.
3. Follow [founder provisioning](platform-control.md) and configure the worker database connection below. Use the ordinary owner application to add products and publish knowledge. On `/admin` select **Businesses → Permissions**. Grant only the workflows being piloted. External grants also require corresponding decisions in **API requirements**.
4. Open **Automation → Rules** and select AI assisted. Review the enabled rules and save. Under **Test rules** try `SHOW PRODUCTS`, `QUOTE BAG01 2` using an existing SKU, or an approved FAQ. The test reads approved facts and live stock. It creates no quotes, bookings, payments or outbound requests. Testing a real confirmation requires an existing buyer conversation.
5. Use **Setup** for daily IST hours, channel permissions, checkout, opt-in delays, invoice issuer, AI consent and private photo indexing. No provider secret belongs in these fields. Only active catalogue variants linked to an indexed group can be image suggestions.
6. Start one scheduler. New requests appear in **Inbox**. **Review** contains proposals, exceptions, future work and completed runs. **Records** contains orders, printable invoices, appointments, quotes, payment evidence and the last 14 closing reports. Refresh to read the latest state.

## Database and process configuration

The existing session API still uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. The automation endpoint asks the Data API for an identity using that same HttpOnly user session. The database checks the live session and confirmed user. A founder request additionally passes the existing AAL2, TOTP and private role checks. Owner requests ignore workspace IDs supplied in the browser.

The server also needs a dedicated database login in the same database as the Data API. The migration creates the non-login group `op_engine_worker`. A database administrator can provision a limited login in a secure SQL session, for example with the following statements and a separately generated password set through a secure channel.

```sql
create role op_runtime login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
grant op_engine_worker to op_runtime;
```

The hosted pilot uses `op_runtime` on its protected branch and a separate `op_production` login in Vercel Production. Both assume the same restricted worker role. Store each URL only in its intended environment. For a rotation, update the matching login and Vercel secret together, redeploy that target and verify the restricted login in its build logs.

Use `OP_ENGINE_DATABASE_URL` with a percent-encoded password and no query parameters. Use the provider’s correct host, port and login format. TLS certificate verification is mandatory. Supply `OP_DB_CA` with the certificate chain when required. Never use the database owner, service role or a browser-exposed variable. Keep the `op_engine` and `orderparthy_private` schemas outside the Data API. The trusted worker can select a workspace and must therefore be protected as a cross-merchant server credential. RLS scopes every engine table and operational read to that transaction. Private functions lock the workspace and reuse the existing inventory commands. Database events retain the workspace owner as the accountable principal and annotate automated acceptance and provider evidence separately.

Use **one** scheduling mechanism per database.

- Run `npm run worker` as a supervised, long-lived process with the same server variables. It checks due work every ten seconds. Each workspace becomes eligible roughly every 40 seconds.
- Or schedule an HTTPS request to `/api/worker` every minute with `Authorization: Bearer <CRON_SECRET>`. Use at least 32 unpredictable characters. No public cron is activated by default. A 503 with a nonzero error count means a workspace needs attention.

Apply `20261213114932_automation_worker_health` before starting the updated scheduler. Both scheduling mechanisms record a database heartbeat. Use `GET /api/worker?health=1` with the same bearer secret to read it without running a sweep. The response contains the last completed sweep and the last sweep that completed without workspace errors, counts for failed and uncertain jobs, and the age in seconds of the oldest due job and oldest expired inventory hold. A `null` age means that no matching work exists. Use this route for monitoring even if the scheduler runs as a separate process.

The founder's **Platform overview → Automation scheduler** shows the same aggregate status after a recent authenticator check. **Refresh** reloads the heartbeat and job counts.

Alert on HTTP 503. It covers a missing heartbeat, a heartbeat at least three minutes old, a workspace error in the latest sweep, an eligible job or expired hold at least two minutes late, or a job awaiting provider reconciliation. Monitor `failed_jobs` separately for unresolved exceptions, including owner review items such as complaints. Future work, approvals waiting for a decision and queued work paused by emergency stop are outside the delay check. To investigate, compare the latest sweep with **Automation → Review** and the founder’s business failure list.

The runtime locks a workspace during each local action. Due jobs are selected with row locks and `SKIP LOCKED`. Committed dispatch leases separate network calls from SQL commits. A definitive 429 or transient transaction conflict gets bounded exponential retries. When delivery cannot be established the job enters **Uncertain**, including after a 90-second abandoned lease. Check the provider console before manually resolving it. Automatic replay is deliberately disabled for ambiguous delivery. Provider acceptance indicates API acceptance only. Message read receipts are outside this pilot.

## Provider mapping

Set `OP_CONNECTIONS` to a JSON array in the server secret store. Each row has `workspace` (UUID), `channel`, `account` (string) and `enabled` (boolean). One account per channel per business is supported. An account cannot belong to multiple workspaces. Do not paste production secrets into test data. Use separate provider test accounts, independent webhook secrets, and a staging host. Keep `OP_LIVE=false` until approvals, privacy and test-account mapping are reviewed. An enabled indicator describes configuration and permissions only.

| Channel | Account and other required fields | Flow |
| --- | --- | --- |
| whatsapp | Phone number ID, `version` such as a supported Graph API version, `token`, `appSecret`, `verifyToken` | Meta subscription and HMAC-signed messages at `/api/webhook`. Text and supported image events. |
| instagram | Professional account ID, `version`, `token`, `appSecret`, `verifyToken` | Instagram messaging webhooks at the same endpoint. Ignores echoes. Uses Instagram Login messaging API. |
| gmail | Mailbox email, `clientId`, `clientSecret`, `refreshToken` | Server refreshes OAuth access, checks the mailbox profile and polls up to the latest 100 inbox messages from the past day. Use read-only and send scopes. No mark-as-read. Plain text and one small image are supported. Unverified or ambiguous messages go to human review. Replies use a new email subject. |
| payments | Razorpay merchant account ID, `keyId`, `keySecret`, `webhookSecret` | Create INR payment links. Subscribe to `payment_link.paid` at `/api/webhook`. HMAC over raw bytes, account, captured status, link, exact amount, currency, reference and open reservation must match. |

Provider dashboards, account authorizations, token rotation, merchant onboarding and app reviews are external prerequisites. Gmail polling is intended for a dedicated low-volume mailbox. The shared inbox links messages by workspace, account, channel and sender. It never merges identities across channels based on a name. All channels use a conservative 24-hour outbound window. No templates, marketing campaigns or bulk sends are enabled. Confirm current channel policies and account eligibility before live use. See [provider references](integrations.md), [Gmail messages](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages), and [Razorpay payment links](https://razorpay.com/docs/api/payments/payment-links/create-standard/).

The optional Vercel AI Gateway assistant requires `OP_AI_KEY`, an approved model, the owner’s permission, a positive daily allowance in paise and `OP_AI_RESERVE_MINOR` per attempt. Set the reserve conservatively above the maximum expected request cost. `OP_AI_MINOR_PER_MILLION` supplies a single conservative blended rate in paise for one million reported tokens. Costs are estimates. Unknown costs consume their reserve, including timeouts. Configure a hard provider budget independently. Actual billing, model availability and retention terms must be verified with the provider. No customer image goes to the FAQ model. The model may select an approved FAQ by index only. Local image comparison uses a resized RGB fingerprint and is sensitive to cropping, lighting and background. It has no ordering authority.

## Business rules and limits

- **Manual** keeps customer messages available for the owner. **AI assisted** requires review of proposed business actions. **Automatic** requires the founder grant and can still require approval by rule. A complaint can pause replies immediately. The owner or founder can stop a business. During a stop, the scheduler still releases expired unpaid stock and moves expired dispatch leases to reconciliation. Signed money events remain recorded during a pause. Already dispatched network requests can still finish. Changed proposals or permissions require renewed review.
- Send `QUOTE SKU 2` for pickup or `QUOTE SKU 2 SHIP 12 Hill Street` where flat-rate delivery and a contact are available. A quote is one fixed-price SKU with an immutable code and a 24-hour expiry. A new quote has a new code. `CONFIRM code` from the same conversation rechecks the exact terms, stock, automation cap and selling increments. Cash and online orders retain the original full-payment and 15-minute reservation policy. No automated COD, advance, discount or tax computation.
- Send `BOOK YYYY-MM-DD HH:MM` for one 30-minute resource, on the hour or half-hour, up to 90 days out. The unique slot prevents double booking. This does not synchronize third-party calendars or support rescheduling.
- `STATUS` reads the latest order for this conversation. Record a tracking reference in **Records** before dispatch. The owner remains responsible for shipment status. The system does not book a courier or infer parcel delivery from message status.
- `REMINDERS ON` opts in before a new quote or reservation. `REMINDERS OFF` withdraws permission. `STOP` blocks sends and takes over the conversation. `START` clears the opt-out, and the owner resumes automation explicitly. Changing conversation ownership invalidates queued bot replies.
- Verified payments are distinct from owner-recorded cash or transfers. A screenshot cannot settle an order. Late or mismatched receipts require reconciliation. Refunds and provider settlements must be reviewed outside this pilot. Non-tax invoices require issuer details and the billing grant. Obtain accountant approval before use. There is no GST filing or statutory e-invoice integration.
- A closing report is a snapshot of same-day bookings, non-cancelled booked value, collections, and current open balances when the worker runs after closing. Review or regenerate business totals separately if records change later. It is saved in the owner workspace. No unsolicited external report is sent.

## Verification and release

Run `npm run test:db` with `PGHOST` set to a local Unix socket directory, `localhost` or a loopback IP and standard PostgreSQL variables for an isolated administrator connection. It uses a single outer rollback and synthetic roles, identities and provider responses. Run the SQL files in `supabase/tests` against that disposable database too. Verify migrations, RLS advisors and any provider test console before enabling a pilot.

Before commercial launch, verify live SMTP, real MFA and account recovery, service credentials and provider app permissions, allowed message windows, privacy and retention of conversations and thumbnails, the issuer and invoice format, payment disputes and settlement reconciliation, scheduler capacity and alerts, backups and restoration, legal terms, plan eligibility and support ownership. Run supervised provider test payments, late captures, revocations and failed sends in staging. Use a small approved pilot before wider access. Disable channel mappings and pause the worker for rollback. Preserve audit, order and payment evidence.
