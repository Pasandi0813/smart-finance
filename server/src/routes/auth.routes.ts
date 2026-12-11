import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { query, withTransaction } from '../db/pool.js';
import { parse } from '../middleware/validate.js';
import { AUTH_COOKIE, requireAuth, signToken, userId } from '../middleware/auth.js';
import { HttpError } from '../utils/httpError.js';
import { createDefaultCategories } from '../services/defaultCategories.js';
import { env, isProd } from '../config/env.js';

const router = Router();

// Slow down brute-force password guessing: max 10 attempts per 15 minutes per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters') // bcrypt only uses the first 72 bytes
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password,
  currency: z.string().length(3).toUpperCase().default('LKR'),
});

const loginSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const BCRYPT_ROUNDS = 12;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true, // JavaScript can't read it → protects against token theft via XSS
    secure: isProd, // HTTPS only in production
    sameSite: 'lax', // not sent on cross-site POSTs → CSRF protection
    maxAge: SEVEN_DAYS_MS,
    path: '/',
  });
}

const publicUser = (u: { id: number; name: string; email: string; currency: string; created_at?: Date }) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  currency: u.currency,
  createdAt: u.created_at,
});

router.post('/register', authLimiter, async (req, res) => {
  const data = parse(registerSchema, req.body);
  const existing = await query('SELECT 1 FROM users WHERE email = $1', [data.email]);
  if (existing.rowCount) throw new HttpError(409, 'An account with this email already exists');

  const hash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const user = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash, currency) VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, currency, token_version, created_at`,
      [data.name, data.email, hash, data.currency],
    );
    await createDefaultCategories(client, rows[0].id);
    await client.query(
      `INSERT INTO notifications (user_id, type, severity, title, message)
       VALUES ($1, 'welcome', 'info', 'Welcome to Smart Finance! 👋',
       'Start by adding your income and expenses, then set a monthly budget to unlock smart alerts.')`,
      [rows[0].id],
    );
    return rows[0];
  });

  setAuthCookie(res, signToken(user.id, user.token_version));
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', authLimiter, async (req, res) => {
  const data = parse(loginSchema, req.body);
  const { rows } = await query('SELECT * FROM users WHERE email = $1', [data.email]);
  const user = rows[0];
  // Same message whether the email or the password is wrong, so attackers can't probe which emails exist.
  const ok = user ? await bcrypt.compare(data.password, user.password_hash) : false;
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');

  setAuthCookie(res, signToken(user.id, user.token_version));
  res.json({ user: publicUser(user) });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { path: '/' });
  res.json({ ok: true });
});

/** Returns the current user or null (200 either way), so the app can check its session quietly on load. */
router.get('/session', (req, res, next) => {
  if (!req.cookies?.[AUTH_COOKIE]) return res.json({ user: null });
  requireAuth(req, res, (err?: unknown) => {
    if (err) {
      res.clearCookie(AUTH_COOKIE, { path: '/' });
      return res.json({ user: null });
    }
    next();
  }).catch(next);
}, async (req, res) => {
  const { rows } = await query('SELECT id, name, email, currency, created_at FROM users WHERE id = $1', [userId(req)]);
  res.json({ user: publicUser(rows[0]) });
});

router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query('SELECT id, name, email, currency, created_at FROM users WHERE id = $1', [userId(req)]);
  res.json({ user: publicUser(rows[0]) });
});

router.patch('/me', requireAuth, async (req, res) => {
  const data = parse(
    z.object({
      name: z.string().trim().min(2).max(100).optional(),
      currency: z.string().length(3).toUpperCase().optional(),
    }),
    req.body,
  );
  const { rows } = await query(
    `UPDATE users SET name = COALESCE($2, name), currency = COALESCE($3, currency)
     WHERE id = $1 RETURNING id, name, email, currency, created_at`,
    [userId(req), data.name ?? null, data.currency ?? null],
  );
  res.json({ user: publicUser(rows[0]) });
});

router.post('/change-password', requireAuth, authLimiter, async (req, res) => {
  const data = parse(z.object({ currentPassword: z.string().min(1), newPassword: password }), req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [userId(req)]);
  if (!(await bcrypt.compare(data.currentPassword, rows[0].password_hash))) {
    throw new HttpError(400, 'Current password is incorrect', { currentPassword: 'Current password is incorrect' });
  }
  const hash = await bcrypt.hash(data.newPassword, BCRYPT_ROUNDS);
  // Bumping token_version logs out every other device.
  const updated = await query(
    'UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1 RETURNING token_version',
    [userId(req), hash],
  );
  setAuthCookie(res, signToken(userId(req), updated.rows[0].token_version));
  res.json({ ok: true });
});

router.delete('/me', requireAuth, async (req, res) => {
  const data = parse(z.object({ password: z.string().min(1) }), req.body);
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [userId(req)]);
  if (!(await bcrypt.compare(data.password, rows[0].password_hash))) throw new HttpError(400, 'Password is incorrect');
  await query('DELETE FROM users WHERE id = $1', [userId(req)]); // cascades to all user data
  res.clearCookie(AUTH_COOKIE, { path: '/' });
  res.json({ ok: true });
});

export default router;
