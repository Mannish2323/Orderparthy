import test from 'node:test';
import assert from 'node:assert/strict';
import { createHealthHandler } from '../lib/health.js';
import endpoint from '../api/health.js';

const env = {
  SUPABASE_URL: 'https://exampleproject.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_fixture_only',
};
const request = (method = 'GET') => new Request('https://orderparthy.example/api/health', { method });
const success = () => Response.json({ status: 'ok', service: 'orderparthy-db' });

test('native endpoint exports a fetch handler', () => {
  assert.equal(typeof endpoint.fetch, 'function');
});

test('reports connected only after a correct database RPC response', async () => {
  let calls = 0;
  const handler = createHealthHandler({ env, fetchImpl: async (url, options) => {
    calls += 1;
    assert.equal(url.href, 'https://exampleproject.supabase.co/rest/v1/rpc/orderparthy_health');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.headers.authorization, undefined);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.body, '{}');
    assert.ok(options.signal instanceof AbortSignal);
    return success();
  } });
  const result = await handler(request());
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await result.json(), { status: 'ok', service: 'orderparthy', database: 'connected' });
  assert.equal(calls, 1);
});

test('HEAD still checks the database and returns no body', async () => {
  let checked = false;
  const handler = createHealthHandler({ env, fetchImpl: async () => { checked = true; return success(); } });
  const result = await handler(request('HEAD'));
  assert.equal(result.status, 200);
  assert.equal(await result.text(), '');
  assert.ok(checked);
});

test('unsupported methods cannot invoke the database', async () => {
  const handler = createHealthHandler({ env, fetchImpl: () => assert.fail('unexpected database call') });
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const result = await handler(request(method));
    assert.equal(result.status, 405);
    assert.equal(result.headers.get('Allow'), 'GET, HEAD');
  }
});

test('missing, legacy, or invalid credentials fail before any request', async () => {
  const cases = [
    {},
    { ...env, SUPABASE_PUBLISHABLE_KEY: 'legacy-jwt' },
    { ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_not_permitted' },
    { ...env, SUPABASE_URL: 'http://exampleproject.supabase.co' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co.attacker.example' },
    { ...env, SUPABASE_URL: 'https://user:password@exampleproject.supabase.co' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co/path' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co?query=1' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co#fragment' },
    { ...env, SUPABASE_URL: 'https://exampleproject.supabase.co:9000' },
  ];
  for (const configuration of cases) {
    const handler = createHealthHandler({ env: configuration, fetchImpl: () => assert.fail('unexpected database call') });
    const result = await handler(request());
    assert.equal(result.status, 503);
    assert.equal((await result.json()).database, 'not_configured');
  }
});

test('upstream errors are unavailable and do not leak provider contents', async () => {
  const handler = createHealthHandler({ env, fetchImpl: async () => new Response('private-provider-detail', { status: 401 }) });
  const result = await handler(request());
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { status: 'unavailable', service: 'orderparthy', database: 'unavailable' });
});

test('unexpected or malformed success bodies cannot report a healthy database', async () => {
  const bodies = ['not json', 'null', '[]', '{"status":"ok"}', '{"status":"ok","service":"different-service"}'];
  for (const body of bodies) {
    const handler = createHealthHandler({ env, fetchImpl: async () => new Response(body) });
    const result = await handler(request());
    assert.equal(result.status, 503);
  }
});

test('network failures do not leak exception messages', async () => {
  const handler = createHealthHandler({ env, fetchImpl: async () => { throw new Error('private-network-detail'); } });
  const result = await handler(request());
  assert.equal(result.status, 503);
  assert.ok(!(await result.text()).includes('private-network-detail'));
});

test('slow database requests are aborted and return unavailable', async () => {
  let aborted = false;
  const handler = createHealthHandler({ env, timeoutMs: 5, fetchImpl: async (_url, { signal }) => {
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        aborted = true;
        reject(new DOMException('Aborted', 'AbortError'));
      }, { once: true });
    });
  } });
  const result = await handler(request());
  assert.equal(result.status, 503);
  assert.ok(aborted);
});

test('failed HEAD requests also have no body', async () => {
  const handler = createHealthHandler({ env: {} });
  const result = await handler(request('HEAD'));
  assert.equal(result.status, 503);
  assert.equal(await result.text(), '');
});

test('preview with a worker requires both connections, production keeps the public probe', async () => {
  let calls = 0;
  const handle = (settings) => createHealthHandler({
    env: { ...env, ...settings },
    fetchImpl: async () => success(),
    checkWorker: async () => { calls++; return true; },
  })(request());
  const preview = { VERCEL_ENV: 'preview', OP_ENGINE_DATABASE_URL: 'fixture' };
  assert.equal((await (await handle(preview)).json()).worker, 'connected');
  assert.equal((await (await handle({ ...preview, VERCEL_ENV: 'production' })).json()).worker, undefined);
  assert.equal((await (await handle({ VERCEL_ENV: 'preview' })).json()).worker, undefined);
  assert.equal(calls, 1);
});

test('worker probe fails closed without leaking credentials or exception details', async (t) => {
  const log = t.mock.method(console, 'warn', () => {});
  for (const checkWorker of [async () => false, async () => { throw new Error('private-certificate-detail'); }]) {
    const health = createHealthHandler({
      env: { ...env, VERCEL_ENV: 'preview', OP_ENGINE_DATABASE_URL: 'private-config' },
      checkWorker, fetchImpl: async () => success(),
    });
    const result = await health(request());
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), {
      status: 'unavailable', service: 'orderparthy', database: 'connected', worker: 'unavailable',
    });
    assert.equal(await (await health(request('HEAD'))).text(), '');
  }
  assert.ok(!JSON.stringify(log.mock.calls.map((call) => call.arguments)).includes('private-'));
});

test('a failed Data API check stops before the worker connection', async () => {
  let calls = 0;
  const health = createHealthHandler({
    env: { ...env, VERCEL_ENV: 'preview', OP_ENGINE_DATABASE_URL: 'fixture' },
    checkWorker: async () => { calls++; return true; },
    fetchImpl: async () => Response.json({}, { status: 401 }),
  });
  assert.equal((await health(request())).status, 503);
  assert.equal(calls, 0);
});
