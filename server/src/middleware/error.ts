import type { Request, Response, NextFunction } from 'express';
import { HttpError } from '../utils/httpError.js';
import { isProd } from '../config/env.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, `Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Central error handler: every thrown error ends up here.
 * Known errors return their message; unexpected ones are logged and return a generic
 * message so internal details (SQL, stack traces) never leak to the client.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  // PostgreSQL unique violation / foreign key violation
  if (err?.code === '23505') return res.status(409).json({ error: 'That record already exists' });
  if (err?.code === '23503') return res.status(400).json({ error: 'Referenced record does not exist' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });

  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.', ...(isProd ? {} : { debug: String(err?.message ?? err) }) });
}
