// Alternative to scheduling the protected /api/worker endpoint. Run one supervisor per deployment.
import { setTimeout as delay } from 'node:timers/promises';
import { poolFrom, runtime } from '../lib/automation/store.js';
import { providers } from '../lib/automation/providers.js';
import { sweep } from '../lib/automation/worker.js';

const pool = poolFrom(process.env),
  within = runtime(pool),
  io = providers();
const shutdown = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown.abort());
try {
  while (!shutdown.signal.aborted) {
    try {
      const { jobs, errors } = await sweep(pool, within, io);
      if (jobs || errors) console.log(JSON.stringify({ jobs, errors }));
    } catch {
      console.error('Automation cycle failed. Check worker database access.');
    }
    if (!shutdown.signal.aborted) await delay(10000, null, { signal: shutdown.signal }).catch(() => {});
  }
} finally {
  await pool.end();
}
