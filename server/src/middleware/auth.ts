import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';

export const AUTH_COOKIE = 'sf_token';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  currency: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface TokenPayload {
  sub: string;
  ver: number;
}

export function signToken(userId: number, tokenVersion: number) {
  return jwt.sign({ ver: tokenVersion }, env.JWT_SECRET, {
    subject: String(userId),
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

/**
 * Protects routes. The JWT is read from an httpOnly cookie (not reachable from JavaScript,
 * so an XSS bug can't steal it). A Bearer header is also accepted for API clients.
 * The token's version must match the user's current token_version, so "log out everywhere"
 * and password changes invalidate old tokens immediately.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = req.cookies?.[AUTH_COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
  if (!token) return next(new HttpError(401, 'Authentication required'));

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as unknown as TokenPayload;
  } catch {
    return next(new HttpError(401, 'Session expired or invalid. Please log in again.'));
  }

  const { rows } = await query<AuthUser & { token_version: number }>(
    'SELECT id, name, email, currency, token_version FROM users WHERE id = $1',
    [Number(payload.sub)],
  );
  const user = rows[0];
  if (!user || user.token_version !== payload.ver) {
    return next(new HttpError(401, 'Session expired or invalid. Please log in again.'));
  }
  req.user = { id: user.id, name: user.name, email: user.email, currency: user.currency };
  next();
}

/** Helper for handlers that run after requireAuth. */
export function userId(req: Request): number {
  if (!req.user) throw new HttpError(401, 'Authentication required');
  return req.user.id;
}
