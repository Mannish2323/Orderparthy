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

/**
 * Read-only database connectivity probe. The RPC returns a constant value and
 * needs only a publishable key. No user or merchant records are queried.
 * Dependencies are injectable for deterministic failure-path tests.
 */
export function createHealthHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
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
