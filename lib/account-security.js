import { createHash, randomBytes } from 'node:crypto';

const PKCE = '__Host-op_pkce';
const RECOVERY = '__Host-op_recovery';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId = id => typeof id === 'string' && UUID.test(id);
const isPending = f => f.status === 'unverified';
const isActive = f => f.status === 'verified';
export const accountActions = new Set([
  'resend_confirmation', 'forgot_password', 'recovery_exchange', 'reset_password',
  'cancel_recovery', 'mfa_status', 'mfa_enroll', 'mfa_restart', 'mfa_verify', 'mfa_remove',
]);
export const clearRecovery = cookie => [cookie(PKCE, '', 0), cookie(RECOVERY, '', 0)];

function ownFactors(user) {
  return (Array.isArray(user?.factors) ? user.factors : [])
    .filter(f => validId(f?.id) && f.factor_type === 'totp' && (isActive(f) || isPending(f)))
    .sort((a,b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id.localeCompare(b.id))
    .map(({ id, status }) => ({ id, status }));
}

// Supabase has already authenticated this exact token at /user. Check that it
// came from a recent recovery exchange, even if someone supplies their own cookie.
function recoveryProof(token, userId) {
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const now = Math.floor(Date.now() / 1000);
    return claims.sub === userId && Array.isArray(claims.amr) &&
      claims.amr.some(a => a.method === 'recovery' && Number.isInteger(a.timestamp) &&
        a.timestamp >= now - 600 && a.timestamp <= now + 30);
  } catch { return false; }
}

export async function accountAction(action, p, context) {
  const { origin, jar, access, upstream, json, cookie, authError, sessionCookies, cleared } = context;
  const fail = (status, error) => json(status, { error });
  const limited = () => fail(429, 'rate_limited');
  const invalidLink = () => fail(400, 'invalid_recovery_link');
  const invalidCode = () => fail(400, 'invalid_mfa_code');
  const unavailable = () => fail(503, 'mfa_unavailable');
  const clear = clearRecovery(cookie);

  if (action === 'cancel_recovery') return json(200, { cancelled: true }, clear);
  if (action === 'resend_confirmation' || action === 'forgot_password') {
    const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return fail(400, 'invalid_email');
    const recovery = action === 'forgot_password';
    const verifier = randomBytes(48).toString('base64url');
    const data = recovery ? {
      email, code_challenge_method: 's256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    } : { type: 'signup', email };
    const path = recovery ? 'recover' : 'resend';
    const { r, result } = await upstream('/auth/v1/' + path + '?redirect_to=' + encodeURIComponent(origin + '/'), data);
    // The response cannot confirm whether an address is registered.
    if (!r.ok && !['user_not_found', 'email_exists', 'user_already_exists', 'email_not_confirmed'].includes(result?.error_code))
      return authError(r, result);
    return json(200, { requested: true }, recovery ? [cookie(PKCE, verifier, 3600), cookie(RECOVERY, '', 0)] : []);
  }

  if (action === 'recovery_exchange') {
    const verifier = jar.get(PKCE);
    if (!verifier || !validId(p.code)) return invalidLink();
    const { r, result } = await upstream('/auth/v1/token?grant_type=pkce', {
      auth_code: p.code, code_verifier: verifier,
    });
    if (r.status === 429) return limited();
    if (r.status >= 500) return fail(503, 'auth_unavailable');
    if (!r.ok || !sessionCookies(result) || !result.user?.email_confirmed_at || result.user.is_anonymous)
      return invalidLink();
    // Keep recovery credentials separate. Never persist the refresh token or log in from the link.
    const factors = ownFactors(result.user).filter(isActive);
    return json(200, { factors }, [cookie(PKCE, '', 0), cookie(RECOVERY, result.access_token, 600)]);
  }

  const reset = action === 'reset_password';
  const token = reset ? jar.get(RECOVERY) : access;
  if (!token) return reset ? invalidLink() : fail(401, 'session_required');
  const user = await upstream('/auth/v1/user', null, token, 'GET');
  if (user.r.status === 401 || user.r.status === 403) return reset ? invalidLink() : fail(401, 'session_required');
  if (!user.r.ok) return authError(user.r, user.result);
  if (!validId(user.result?.id) || !user.result.email_confirmed_at || user.result.is_anonymous === true)
    return fail(403, 'confirmed_owner_required');
  const factors = ownFactors(user.result);
  const active = factors.filter(isActive);
  const pending = factors.filter(isPending);
  if (action === 'mfa_status') return json(200, { account_id: user.result.id, factors });

  async function verify(allowed) {
    if (!allowed.some(f => f.id === p.factor_id) || typeof p.code !== 'string' || !/^\d{6}$/.test(p.code))
      return invalidCode();
    const path = '/auth/v1/factors/' + p.factor_id;
    const challenge = await upstream(path + '/challenge', {}, token);
    if (challenge.r.status === 429) return limited();
    if (!challenge.r.ok || !validId(challenge.result?.id)) return unavailable();
    const { r, result } = await upstream(path + '/verify', { challenge_id: challenge.result.id, code: p.code }, token);
    if (!r.ok) return r.status === 429 ? limited() : invalidCode();
    return sessionCookies(result) ? result : unavailable();
  }
  if (reset) {
    if (!recoveryProof(token, user.result.id)) return invalidLink();
    if (typeof p.password !== 'string' || p.password.length < 12 || p.password.length > 128)
      return fail(400, 'weak_password');
    let recoveryToken = token;
    if (active.length) {
      const checked = await verify(active);
      if (checked instanceof Response) return checked;
      recoveryToken = checked.access_token;
    }
    const { r, result } = await upstream('/auth/v1/user', { password: p.password }, recoveryToken, 'PUT');
    if (result?.error_code === 'same_password') return fail(400, 'same_password');
    if (!r.ok) return authError(r, result);
    let revoked = false;
    try {
      revoked = (await upstream('/auth/v1/logout?scope=global', {}, recoveryToken)).r.ok;
    } catch { /* Password already changed. Report the revocation outcome separately. */ }
    return json(200, { changed: true, provider_revoked: revoked }, [...cleared(), ...clear]);
  }
  if (action === 'mfa_verify') {
    const checked = await verify(factors);
    if (checked instanceof Response) return checked;
    return json(200, { verified: true }, sessionCookies(checked));
  }

  // Only a fresh code from a different verified device can retire an active factor.
  // A pending factor can never authorize a replacement or removal.
  const remove = action === 'mfa_remove';
  const restart = action === 'mfa_restart';
  if (remove && (active.length < 2 || !active.some(f => f.id === p.target_id) || p.target_id === p.factor_id))
    return fail(409, 'backup_required');
  if (restart && !pending.some(f => f.id === p.target_id)) return fail(409, 'mfa_factor_changed');
  if (!restart && !remove && (pending.length || active.length >= 2)) return fail(409, 'mfa_factor_exists');
  let current = token, rotated = [];
  if (active.length) {
    const checked = await verify(active);
    if (checked instanceof Response) return checked;
    current = checked.access_token;
    rotated = sessionCookies(checked);
  }
  const mfaError = r => json(r.status === 429 ? 429 : 503, { error: r.status === 429 ? 'rate_limited' : 'mfa_unavailable' }, rotated);
  if (restart || remove) {
    const { r } = await upstream('/auth/v1/factors/' + p.target_id, null, current, 'DELETE');
    if (!r.ok) return mfaError(r);
    if (remove) return json(200, { removed: true }, rotated);
  }
  const { r, result } = await upstream('/auth/v1/factors', {
    factor_type: 'totp', issuer: 'Orderparthy', friendly_name: 'Orderparthy ' + randomBytes(4).toString('hex'),
  }, current);
  if (!r.ok || !validId(result?.id) || typeof result?.totp?.secret !== 'string' ||
      !/^[A-Z2-7=]{16,128}$/i.test(result.totp.secret)) return mfaError(r);
  return json(200, { factor_id: result.id, manual_key: result.totp.secret }, rotated);
}
