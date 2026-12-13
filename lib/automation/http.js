import { config, cookies } from '../workspace-api.js';
import { createMediaHandler } from '../product-media-api.js';
import { command } from './commands.js';
import { connections, ingest, poolFrom, ready, receipt, runtime } from './store.js';
import { bounded, metaEvents, paidLink, providers, sameSecret, signed, thumbnail } from './providers.js';
import { requireValue, uuid } from './planner.js';
import { sweep, workerHealth } from './worker.js';

const json = (status, value) =>
  Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
const err = (status, error) => json(status, { error });
const fail = (e) =>
  e.safe
    ? err(
        e.safe === 'access_denied'
          ? 403
          : e.safe === 'engine_unavailable'
            ? 503
            : e.safe === 'request_too_large'
              ? 413
              : 409,
        e.safe
      )
    : e instanceof SyntaxError
      ? err(400, 'invalid_request')
      : err(503, 'engine_unavailable');

export function automationApi({ env = process.env, fetchImpl = fetch, pool } = {}) {
  return async function handle(req) {
    if (req.method !== 'POST') return err(405, 'method_not_allowed');
    if (
      req.headers.get('origin') !== new URL(req.url).origin ||
      req.headers.get('sec-fetch-site') === 'cross-site'
    )
      return err(403, 'origin_not_allowed');
    if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') || ''))
      return err(415, 'json_required');
    const token = cookies(req).get('__Host-op_access');
    if (!token) return err(401, 'session_required');
    const cfg = config(env);
    if (!cfg) return err(503, 'not_configured');
    try {
      const { action, payload: p = {} } = JSON.parse((await bounded(req, 32768)).toString()) || {};
      requireValue(
        typeof action === 'string' &&
          /^(engine|founder)_\w+$/.test(action) &&
          p &&
          typeof p === 'object' &&
          !Array.isArray(p)
      );
      const founder = action.startsWith('founder_');
      const response = await fetchImpl(new URL('/rest/v1/rpc/orderparthy_engine_identity', cfg.url), {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
        headers: { apikey: cfg.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ founder }),
      });
      const id = await response.json().catch(() => null);
      if (response.status === 401 || id?.message === 'session_required') return err(401, 'session_required');
      if (response.status === 403 && ['recent_mfa_required', 'mfa_required', 'platform_mfa_required', 'platform_access_denied'].includes(id?.message))
        return err(403, id.message);
      if (!response.ok || !uuid(id?.actor) || id.founder !== founder)
        return response.status === 403 ? err(403, 'access_denied') : err(503, 'engine_unavailable');
      if (action === 'founder_health')
        return json(200, { data: await workerHealth(pool || poolFrom(env)) });
      const w = founder ? p.workspace : id.workspace;
      requireValue(uuid(w), 'access_denied');
      if (action === 'engine_index') {
        requireValue(uuid(p.id));
        const image = await createMediaHandler({ env, fetchImpl })(
          new Request(new URL('/api/media?id=' + p.id, req.url), {
            headers: { cookie: req.headers.get('cookie'), 'sec-fetch-site': 'same-origin' },
          })
        );
        requireValue(image.ok, 'media_unavailable');
        p.fingerprint = (await thumbnail(await bounded(image, 2097152))).fingerprint;
      }
      const within = runtime(pool || poolFrom(env), env);
      return json(200, { data: await within(w, (ctx) => command(ctx, action, p, id)) });
    } catch (e) {
      return fail(e);
    }
  };
}
export function webhookApi({ env = process.env, fetchImpl = fetch, pool } = {}) {
  return async function hook(req) {
    if (env.OP_LIVE !== 'true') return err(503, 'disabled');
    try {
      const rows = connections(env).filter(ready),
        q = new URL(req.url).searchParams;
      if (req.method === 'GET') {
        const challenge = q.get('hub.challenge');
        if (
          q.get('hub.mode') === 'subscribe' &&
          /^\d{1,80}$/.test(challenge) &&
          rows.some(
            (r) =>
              ['whatsapp', 'instagram'].includes(r.channel) &&
              sameSecret(q.get('hub.verify_token'), r.verifyToken)
          )
        )
          return new Response(challenge, {
            headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
          });
        return err(403, 'invalid_challenge');
      }
      if (req.method !== 'POST') return err(405, 'method_not_allowed');
      const bytes = await bounded(req, 1_000_000);
      const payment = req.headers.has('x-razorpay-signature');
      const valid = rows.filter((r) =>
        payment
          ? r.channel === 'payments' &&
            signed(bytes, req.headers.get('x-razorpay-signature'), r.webhookSecret)
          : ['whatsapp', 'instagram'].includes(r.channel) &&
            signed(bytes, req.headers.get('x-hub-signature-256'), r.appSecret, 'sha256=')
      );
      if (!valid.length) return err(403, 'signature_required');
      const data = JSON.parse(bytes.toString());
      const within = runtime(pool || poolFrom(env), env);
      if (payment) {
        const r = valid.find((row) => row.account === data.account_id);
        if (!r) return err(403, 'account_mismatch');
        const event = paidLink(data);
        if (event) await within(r.workspace, (ctx) => receipt(ctx, event));
      } else {
        const io = providers(fetchImpl);
        for (const m of metaEvents(data)) {
          const r = valid.find((row) => row.channel === m.channel && row.account === m.account);
          if (!r) return err(403, 'account_mismatch');
          if (m.imageId || m.imageURL)
            try {
              Object.assign(m, await io.image(m, r));
            } catch {
              m.untrusted = true;
            }
          if (m.text.length > 4000) {
            m.text = m.text.slice(0, 4000);
            m.untrusted = true;
          }
          await within(r.workspace, (ctx) => ingest(ctx, m));
        }
      }
      return json(200, { received: true });
    } catch (e) {
      return fail(e);
    }
  };
}
export function workerApi({ env = process.env, fetchImpl = fetch, pool } = {}) {
  return async function worker(req) {
    if (!['GET', 'POST'].includes(req.method)) return err(405, 'method_not_allowed');
    if (
      !env.CRON_SECRET ||
      env.CRON_SECRET.length < 32 ||
      !sameSecret(req.headers.get('authorization'), 'Bearer ' + env.CRON_SECRET)
    )
      return err(403, 'access_denied');
    try {
      const db = pool || poolFrom(env);
      if (new URL(req.url).searchParams.get('health') === '1') {
        if (req.method !== 'GET') return err(405, 'method_not_allowed');
        const health = await workerHealth(db);
        return json(health.status === 'ok' ? 200 : 503, health);
      }
      const result = await sweep(db, runtime(db, env), providers(fetchImpl));
      return json(result.errors ? 503 : 200, result);
    } catch {
      return err(503, 'engine_unavailable');
    }
  };
}
