// Netlify Functions entry point.
// Netlify runs this for every /api/* request (see netlify.toml). serverless-http adapts
// Netlify's event format to the same Express app the normal server uses
// (compiled to server/dist by `npm run build`).
const serverless = require('serverless-http');

let ready = null;
function init() {
  // Load the app and run migrations (plus the optional demo seed) once per cold start.
  ready ??= (async () => {
    const [{ createApp }, { migrate }, { ensureDemoAccount }, { env }] = await Promise.all([
      import('../../server/dist/app.js'),
      import('../../server/dist/db/migrate.js'),
      import('../../server/dist/db/seed.js'),
      import('../../server/dist/config/env.js'),
    ]);
    await migrate(false);
    if (env.SEED_DEMO) await ensureDemoAccount().catch((e) => console.error('Demo seed failed:', e));
    return serverless(createApp(), { binary: ['application/pdf', 'text/csv'] });
  })().catch((e) => {
    ready = null; // allow a retry on the next request
    throw e;
  });
  return ready;
}

exports.handler = async (event, context) => {
  // Requests arrive as /.netlify/functions/api/... or /api/...; Express expects /api/...
  const prefix = '/.netlify/functions/api';
  if (event.path && event.path.startsWith(prefix)) event.path = '/api' + event.path.slice(prefix.length);
  const run = await init();
  return run(event, context);
};
