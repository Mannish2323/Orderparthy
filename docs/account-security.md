# Account access and founder operations

## Sign in and recover an account

1. Open [Orderparthy](https://orderparthy.vercel.app/), choose **Create account** and use a unique password of at least 12 characters. Confirm the email before signing in. Use **Resend confirmation** for a missing or expired signup link.
2. For a forgotten password, open [Forgot password](https://orderparthy.vercel.app/#forgot-password), enter the account email and choose **Send reset link**. The form also opens from the sign-in error with the entered email filled in. Open the latest email link in the browser profile that requested it. Request another link if the profile changed or the link expired. Confirm the new password and, if enrolled, enter a current authenticator code. Sign in again. A successful reset requests global sign-out and displays a warning if the provider did not confirm it.
3. Choose **Account security** before business setup, **Settings → Manage authenticators** after setup, or use [Platform control](https://orderparthy.vercel.app/admin). Save the time-based setup key in your authenticator and enter its six-digit code. Match devices by the displayed ID ending. An interrupted setup can be restarted, which invalidates the unfinished key.
4. Add a backup authenticator on a separate device using a fresh code from the first. Check that both work. To retire a lost device, sign in with the backup and confirm the removal with that backup. The app keeps at least one verified device on an enrolled account.
5. If all factors are lost, involve a trusted operator. Revoke any founder assignment first. Verify the person independently using an established contact method, revoke active sessions and use Supabase Auth's administrative recovery process. Review factor and sign-in activity. Require a fresh enrollment, a separate identity check and explicit authorization before reinstating access. Never request passwords, recovery links, OTPs or setup keys in chat.

## Supabase Auth and SMTP

Use the existing project's Auth settings. Keep email confirmation and TOTP enrollment and verification enabled. Disable anonymous sign-in. The app requires 12 characters for new passwords. Set the same minimum at the provider to cover direct Auth clients. Use the canonical HTTPS site URL and allow the exact application root `https://orderparthy.vercel.app/` for redirects. Check the final destination of a real confirmation and a reset before inviting merchants. Avoid broad preview wildcards. If a link lands on localhost, correct the site and redirect settings before requesting another email.

The [default Supabase mail service](https://supabase.com/docs/guides/auth/auth-smtp) is for approved team addresses and has a low project-wide rate limit. A send timestamp does not establish inbox delivery. Keep public onboarding closed during this test. Review spam, Auth logs, recipient eligibility and rate limits before retrying.

For public delivery, verify the sending domain, SPF and DKIM with the chosen provider. Configure its SMTP host, TLS port, account, password and verified From address in Supabase Auth's email settings only. Disable link tracking, test confirmation and recovery on an approved non-team mailbox, and check bounce handling and limits. Never expose SMTP credentials to the app, repository, browser or logs. Review the leaked-password protection advisory before launch.

## Founder assignment and revocation

Signup, email verification and MFA do not assign roles. The privileged operator must verify the approved person's exact account UUID and confirmed address through a trusted channel. Ask the person to sign in and verify TOTP on their own device within five minutes of the grant. The assignment helper checks both identifiers and a live, recently verified session. It is private and unavailable through the app or authenticated RPCs.

Run one parameterized statement at a time from a trusted database administration connection. Bind the verified UUID and email for a grant. Bind the UUID alone for revocation.

```sql
select orderparthy_private.set_founder($1::uuid, $2::text, true);
```

```sql
select orderparthy_private.set_founder($1::uuid, null, false);
```

Check the active flag and the private `founder_history` record. Ask the owner to refresh **Check founder access**. A grant requires a current AAL2 session with a verified TOTP factor to open the console. A revocation blocks subsequent privileged requests even with an existing access token. Founder decisions and founder automation controls require a TOTP check within five minutes. Review and resubmit a change after reauthentication. There is no automatic retry of the decision.

## Verification

- Run `npm run build`, `npm test`, `npm run test:postgres` and `npm run test:postgres -- --upgrade` with a disposable loopback database as described in [database checks](product-quantity.md). The SQL suite checks owner RLS, revoked or expired sessions, MFA, stale proof, direct function permissions and founder audit records.
- For browser acceptance, use isolated Supabase Auth, SMTP capture, PostgREST and PostgreSQL. Exercise confirmation, password recovery in the same browser, an incorrect code, interrupted enrollment, a second device, login with the second device, removal, founder approval and revocation. Test missing browser proof and reuse of the old password. Confirm that no manual key remains in the page after setup.
- Repeat the delivery and sign-in checks with the approved hosted team address. Verify the live redirect, reset, authenticator and role separately. Use the shared prelaunch database only for approved accounts. Keep delivery channels, payments and scheduled jobs off.

The API keeps access and refresh tokens in Secure HttpOnly cookies. Password recovery uses PKCE S256 and a separate 10-minute recovery cookie. The app checks a Supabase-authenticated recovery proof before changing a password. The database checks active sessions and current verified factors for owner reads, command RPCs and the automation identity lookup. The server-only worker has a separate, restricted execution path.
