// Fail the protected pilot build if its read-only probes cannot connect.
// Other previews and production keep their existing offline build checks.
if (process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'feature/automation-engine') {
  const { createHealthHandler, checkWorkerConnection } = await import('../lib/health.js');
  const { poolFrom } = await import('../lib/automation/store.js');
  if (process.env.OP_LIVE !== 'false' || process.env.OP_CONNECTIONS !== '[]' ||
      process.env.CRON_SECRET || !process.env.OP_ENGINE_DATABASE_URL) {
    throw new Error('Check the pilot worker settings. Keep all live connections and scheduling disabled.');
  }
  let pool;
  try {
    const probe = createHealthHandler({
      checkWorker: async (env) => {
        pool = poolFrom(env);
        return checkWorkerConnection(env, pool);
      },
    });
    const response = await probe(new Request('https://preview.invalid/api/health'));
    const result = await response.json();
    if (!response.ok || result.database !== 'connected' || result.worker !== 'connected') {
      throw new Error('Pilot database readiness check failed');
    }
    console.log('Pilot checks passed: Data API, TLS worker role, empty workspace scope, live channels disabled.');
  } finally {
    if (pool) await pool.end();
  }
}
