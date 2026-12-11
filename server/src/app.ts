import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { env, isProd } from './config/env.js';
import { pool } from './db/pool.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import authRoutes from './routes/auth.routes.js';
import categoryRoutes from './routes/categories.routes.js';
import transactionRoutes from './routes/transactions.routes.js';
import budgetRoutes from './routes/budgets.routes.js';
import goalRoutes from './routes/goals.routes.js';
import notificationRoutes from './routes/notifications.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import reportRoutes from './routes/reports.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render/Railway's proxy: needed for correct client IPs in rate limiting

  // Security headers (Content-Security-Policy, X-Frame-Options, HSTS, ...)
  app.use(helmet());
  // In development the React dev server runs on another port, so allow it with credentials.
  // In production the API and the frontend share one origin, so CORS isn't needed.
  if (!isProd) app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use(morgan(isProd ? 'combined' : 'dev'));

  // General API rate limit (per IP) to blunt abuse.
  app.use(
    '/api',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: env.NODE_ENV === 'test' ? 100_000 : 600, standardHeaders: 'draft-8', legacyHeaders: false }),
  );

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', ai: env.ANTHROPIC_API_KEY ? 'enabled' : 'rules-only', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/transactions', transactionRoutes);
  app.use('/api/budgets', budgetRoutes);
  app.use('/api/goals', goalRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api', notFoundHandler);

  // Production: serve the built React app from the same server (single deployable service).
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1y', index: false }));
    // Any non-API route returns index.html so React Router can handle it.
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
