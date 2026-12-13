// Vercel runs this in a separate process after the offline unit tests.
import { pathToFileURL } from 'node:url';
import { createHealthHandler, checkWorkerConnection } from '../lib/health.js';
import { poolFrom } from '../lib/automation/store.js';

export async function verifyDeployment(env, { fetchImpl = fetch, getPool = poolFrom } = {}) {
  const production = env.VERCEL_ENV === 'production';
  const pilot = env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'feature/automation-engine';
  if (!production && !pilot) return;
  const invalidScheduler = Boolean(env.CRON_SECRET && (!production || env.CRON_SECRET.length < 32));
  if (env.OP_LIVE !== 'false' || env.OP_CONNECTIONS !== '[]' || invalidScheduler ||
      !env.OP_ENGINE_DATABASE_URL || !env.OP_DB_CA) {
    throw new Error('Worker settings incomplete or live processing enabled during prelaunch.');
  }
  let pool;
  try {
    const probe = createHealthHandler({
      env, fetchImpl, verifyWorker: true,
      checkWorker: async () => {
        pool = getPool(env);
        return checkWorkerConnection(env, pool);
      },
    });
    const response = await probe(new Request('https://deployment.invalid/api/health'));
    const result = await response.json();
    if (!response.ok || result.database !== 'connected' || result.worker !== 'connected') {
      throw new Error('Database readiness check failed');
    }
    console.log(production ? 'Production checks passed' : 'Pilot checks passed',
      'Data API, TLS worker role, empty workspace scope, live channels disabled.');
  } finally {
    if (pool) await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifyDeployment(process.env);
}
