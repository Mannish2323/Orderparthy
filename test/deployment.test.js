import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyDeployment } from '../scripts/verify-deployment.mjs';

const production = {
  VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main',
  SUPABASE_URL: 'https://fixture.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  OP_LIVE: 'false', OP_CONNECTIONS: '[]', OP_ENGINE_DATABASE_URL: 'fixture', OP_DB_CA: 'fixture',
};

function connections(login) {
  const statements = [];
  const getPool = () => ({
    connect: async () => ({
      async query(sql, params) {
        statements.push(sql);
        return { rows: [{ ready: params?.[0] === login }] };
      },
      release() { statements.push('release'); },
    }),
    async end() { statements.push('end'); },
  });
  const fetchImpl = async () => Response.json({ status: 'ok', service: 'orderparthy-db' });
  return { getPool, fetchImpl, statements };
}

test('production checks the dedicated login and releases the read-only probe', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const db = connections('op_production');
  await verifyDeployment({ ...production, CRON_SECRET: crypto.randomUUID() }, db);
  assert.deepEqual(log.mock.calls.map(call => call.arguments[0]), ['Production checks passed']);
  assert.ok(db.statements.includes('set local role op_engine_worker'));
  assert.match(db.statements.join(' '), /session_user.* = \$1/);
  assert.deepEqual(db.statements.slice(-3), ['commit', 'release', 'end']);
  assert.doesNotMatch(db.statements.join(' '), /enter_workspace|insert into|delete from/i);
});

test('preview and production cannot share the worker login', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const warning = t.mock.method(console, 'warn', () => {});
  const preview = { ...production, VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feature/automation-engine' };
  await verifyDeployment(preview, connections('op_runtime'));
  await assert.rejects(verifyDeployment({ ...preview, CRON_SECRET: crypto.randomUUID() }, connections()), /prelaunch/);
  for (const [target, login] of [[production, 'op_runtime'], [preview, 'op_production']]) {
    const db = connections(login);
    await assert.rejects(verifyDeployment(target, db), /readiness check failed/);
    assert.equal(db.statements.at(-1), 'end');
  }
  assert.deepEqual(log.mock.calls.map(call => call.arguments[0]), ['Pilot checks passed']);
  assert.equal(warning.mock.callCount(), 2);
});

test('missing TLS configuration or live processing blocks a prelaunch deployment', async () => {
  for (const override of [{ OP_DB_CA: '' }, { OP_ENGINE_DATABASE_URL: '' }, { OP_LIVE: 'true' },
    { OP_CONNECTIONS: '[{}]' }, { CRON_SECRET: 'scheduled' }]) {
    await assert.rejects(verifyDeployment({ ...production, ...override }, connections()), /prelaunch/);
  }
});

test('unrelated previews stay offline and failed Data API probes skip the pool', async () => {
  const db = connections('op_production');
  await verifyDeployment({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'other' }, db);
  await assert.rejects(verifyDeployment(production, {
    ...db, fetchImpl: async () => Response.json({}, { status: 503 }),
  }), /readiness check failed/);
  assert.deepEqual(db.statements, []);
});
