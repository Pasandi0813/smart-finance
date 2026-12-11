import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, userId } from '../middleware/auth.js';
import { idParam, parse } from '../middleware/validate.js';
import { notFound } from '../utils/httpError.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const { unreadOnly, limit } = parse(
    z.object({ unreadOnly: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }),
    req.query,
  );
  const uid = userId(req);
  const [list, count] = await Promise.all([
    query(
      `SELECT id, type, severity, title, message, is_read AS "isRead", created_at AS "createdAt"
       FROM notifications WHERE user_id = $1 ${unreadOnly === 'true' ? 'AND NOT is_read' : ''}
       ORDER BY created_at DESC, id DESC LIMIT $2`,
      [uid, limit],
    ),
    query('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND NOT is_read', [uid]),
  ]);
  res.json({ notifications: list.rows, unreadCount: count.rows[0].n });
});

router.patch('/read-all', async (req, res) => {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read', [userId(req)]);
  res.json({ ok: true });
});

router.patch('/:id/read', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Notification');
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Notification');
  res.status(204).end();
});

export default router;
