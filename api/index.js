// Vercel serverless entry point.
// Vercel runs this file as a function for every /api/* request (see vercel.json).
// It reuses the same Express app as the normal server, compiled to server/dist by `npm run build`.
import { createApp } from '../server/dist/app.js';
import { migrate } from '../server/dist/db/migrate.js';
import { ensureDemoAccount } from '../server/dist/db/seed.js';
import { env } from '../server/dist/config/env.js';

const app = createApp();

// Run migrations (and the optional demo seed) once per cold start, before the first request.
let ready = null;
function init() {
  ready ??= (async () => {
    await migrate(false);
    if (env.SEED_DEMO) await ensureDemoAccount().catch((e) => console.error('Demo seed failed:', e));
  })().catch((e) => {
    ready = null; // allow a retry on the next request
    throw e;
  });
  return ready;
}

export default async function handler(req, res) {
  await init();
  return app(req, res);
}
