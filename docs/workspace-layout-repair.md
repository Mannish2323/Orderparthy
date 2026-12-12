# Workspace layout and recovery repair

- Removed forced heading breaks that joined adjacent words on narrow screens.
- Corrected grid shrink behavior, wrapped action/status labels, table-contained horizontal scrolling and footer/replay alignment.
- Kept form error feedback close to the submitted form with focus, safe error labels, bounded browser requests and retry controls for failed initial/section loads. Failed mutations are not automatically retried, except existing authenticated session refresh behavior where applicable.
- Preserved the HD intro, brand assets, database, access rules and AI pilot gate.

Verification: the mobile joined-word issue was reproduced with a local Chromium fixture of the existing markup/rules. Representative sign-in and catalogue/error layouts were checked at 320, 375, 390, 768, 1024 and 1440 CSS pixels. This is not a real authenticated production browser session. Node tests cover response mapping, malformed/network responses, timeouts and recovery hooks; production SMTP and account-specific error reproduction remain separate.
