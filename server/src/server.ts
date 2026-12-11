import { createApp } from './app.js';
import { env } from './config/env.js';
import { migrate } from './db/migrate.js';
import { pool } from './db/pool.js';
import { ensureDemoAccount } from './db/seed.js';

async function main() {
  // Apply any pending database migrations before accepting traffic.
  await migrate();
  // Optional: create the demo account on first start (handy for hosted demos).
  if (env.SEED_DEMO) await ensureDemoAccount().catch((e) => console.error('Demo seed failed:', e));
  const server = createApp().listen(env.PORT, () => {
    console.log(`🚀 Smart Finance API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Graceful shutdown: finish in-flight requests, then close DB connections.
  const shutdown = () => {
    console.log('Shutting down...');
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
