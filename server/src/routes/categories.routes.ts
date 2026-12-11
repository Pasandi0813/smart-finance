import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, userId } from '../middleware/auth.js';
import { hexColor, idParam, parse } from '../middleware/validate.js';
import { notFound } from '../utils/httpError.js';

const router = Router();
router.use(requireAuth);

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(50),
  type: z.enum(['income', 'expense']),
  color: hexColor.default('#6366f1'),
  icon: z.string().trim().max(30).default('tag'),
});

router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.name, c.type, c.color, c.icon, COUNT(t.id)::int AS "transactionCount"
     FROM categories c LEFT JOIN transactions t ON t.category_id = c.id
     WHERE c.user_id = $1 GROUP BY c.id ORDER BY c.type DESC, c.name`,
    [userId(req)],
  );
  res.json({ categories: rows });
});

router.post('/', async (req, res) => {
  const data = parse(categorySchema, req.body);
  const { rows } = await query(
    `INSERT INTO categories (user_id, name, type, color, icon) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, type, color, icon`,
    [userId(req), data.name, data.type, data.color, data.icon],
  );
  res.status(201).json({ category: { ...rows[0], transactionCount: 0 } });
});

router.put('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const data = parse(categorySchema.omit({ type: true }), req.body);
  // "AND user_id = $2" on every query = users can only ever touch their own data.
  const { rows } = await query(
    `UPDATE categories SET name = $3, color = $4, icon = $5 WHERE id = $1 AND user_id = $2
     RETURNING id, name, type, color, icon`,
    [id, userId(req), data.name, data.color, data.icon],
  );
  if (!rows[0]) throw notFound('Category');
  res.json({ category: rows[0] });
});

router.delete('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  // Transactions in this category are kept and become "Uncategorized" (ON DELETE SET NULL).
  const { rowCount } = await query('DELETE FROM categories WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Category');
  res.status(204).end();
});

export default router;
