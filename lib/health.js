const SERVICE = 'orderparthy';
const TIMEOUT_MS = 5_000;

function readConfiguration(env) {
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  if (typeof key !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    return null;
  }

  try {
    const url = new URL(env.SUPABASE_URL);
    if (
      url.protocol !== 'https:' ||
      !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
      url.username || url.password || url.port ||
      url.pathname !== '/' || url.search || url.hash
    ) {
      return null;
    }
    return { url: new URL('/rest/v1/rpc/orderparthy_health', url), key };
  } catch {
    return null;
  }
}

function response(request, status, payload, extraHeaders = {}) {
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

// The deployment check uses the TLS worker pool independently of the Data API.
// Use the same transaction and role as a job, without picking a merchant or running it.
export async function checkWorkerConnection(env, pool) {
  const { poolFrom, transaction } = await import('./automation/store.js');
  return transaction(pool ?? poolFrom(env), async ({ one }) => {
    const row = await one(`select current_user = 'op_engine_worker'
      and op_engine.scope() is null
      and has_table_privilege(current_user, 'op_engine.jobs', 'SELECT')
      and session_user::text = $1
      and exists (select 1 from pg_roles where rolname = session_user
        and rolcanlogin and not rolinherit and not rolsuper and not rolbypassrls
        and not rolcreatedb and not rolcreaterole and not rolreplication) as ready`,
      env.VERCEL_ENV === 'production' ? 'op_production' : 'op_runtime');
    return row?.ready === true;
  });
}

function workerFailure(error) {
  if (/tenant or user not found/i.test(error?.message ?? '')) return 'pooler_route';
  if (/certificate|self.signed|issuer/i.test(error?.message ?? '')) return 'certificate';
  if (['28P01', '28000', '42501', 'ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT'].includes(error?.code))
    return error.code;
  return 'connection';
}

/**
 * Read-only database connectivity probe. The RPC returns a constant value and
 * needs only a publishable key. No user or merchant records are queried.
 * Dependencies are injectable for deterministic failure-path tests.
 */
export function createHealthHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
  checkWorker = checkWorkerConnection,
  verifyWorker = env.VERCEL_ENV === 'preview' && Boolean(env.OP_ENGINE_DATABASE_URL),
} = {}) {
  return async function health(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return response(request, 405, { error: 'method_not_allowed' }, { Allow: 'GET, HEAD' });
    }

    const configuration = readConfiguration(env);
    if (!configuration) {
      return response(request, 503, {
        status: 'unavailable', service: SERVICE, database: 'not_configured',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const upstream = await fetchImpl(configuration.url, {
        method: 'POST',
        headers: {
          apikey: configuration.key,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: '{}',
        signal: controller.signal,
        redirect: 'error',
        cache: 'no-store',
      });
      if (!upstream.ok) throw new Error('upstream_unavailable');
      const payload = await upstream.json();
      if (
        !payload || Array.isArray(payload) ||
        payload.status !== 'ok' || payload.service !== 'orderparthy-db'
      ) {
        throw new Error('unexpected_probe_response');
      }
      if (verifyWorker) {
        try {
          if (!(await checkWorker(env))) throw new Error('role_unavailable');
        } catch (error) {
          console.warn('Worker connection check failed', workerFailure(error));
          return response(request, 503, {
            status: 'unavailable', service: SERVICE, database: 'connected', worker: 'unavailable',
          });
        }
        return response(request, 200, {
          status: 'ok', service: SERVICE, database: 'connected', worker: 'connected',
        });
      }
      return response(request, 200, {
        status: 'ok', service: SERVICE, database: 'connected',
      });
    } catch {
      // Do not expose provider responses, exception messages, or configuration.
      return response(request, 503, {
        status: 'unavailable', service: SERVICE, database: 'unavailable',
      });
    } finally {
      clearTimeout(timer);
    }
  };
}
