import { createHealthHandler } from '../lib/health.js';

// Native Vercel Node.js Function using the Web Request/Response API.
export default { fetch: createHealthHandler() };
