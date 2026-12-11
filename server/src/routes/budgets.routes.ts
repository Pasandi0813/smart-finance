import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, userId } from '../middleware/auth.js';
import { idParam, money, monthStr, parse } from '../middleware/validate.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { currentMonth, shiftMonth } from '../utils/dates.js';
import { getBudgets } from '../services/budgets.js';
import { checkBudgetAlerts } from '../services/alerts.js';

const router = Router();
router.use(requireAuth);

const budgetSchema = z.object({
  month: monthStr,
  amount: money,
  categoryId: z.coerce.number().int().positive().nullable().default(null), // null = overall budget
});

router.get('/', async (req, res) => {
  const { month } = parse(z.object({ month: monthStr.default(() => currentMonth()) }), req.query);
  res.json({ month, budgets: await getBudgets(userId(req), month) });
});

/** Create or update (upsert) the budget for a category + month. */
router.post('/', async (req, res) => {
  const uid = userId(req);
  const data = parse(budgetSchema, req.body);
  if (data.categoryId) {
    const { rows } = await query('SELECT type FROM categories WHERE id = $1 AND user_id = $2', [data.categoryId, uid]);
    if (!rows[0]) throw new HttpError(400, 'Category not found', { categoryId: 'Category not found' });
    if (rows[0].type !== 'expense') throw new HttpError(400, 'Budgets can only be set on expense categories', { categoryId: 'Choose an expense category' });
  }
  const { rows } = await query(
    `INSERT INTO budgets (user_id, category_id, month, amount) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, COALESCE(category_id, 0), month) DO UPDATE SET amount = EXCLUDED.amount
     RETURNING id`,
    [uid, data.categoryId, data.month, data.amount],
  );
  await checkBudgetAlerts(uid, data.month, req.user!.currency).catch(console.error);
  const budget = (await getBudgets(uid, data.month)).find((b) => b.id === rows[0].id);
  res.status(201).json({ budget });
});

router.put('/:id', async (req, res) => {
  const uid = userId(req);
  const { id } = parse(idParam, req.params);
  const { amount } = parse(z.object({ amount: money }), req.body);
  const { rows } = await query('UPDATE budgets SET amount = $3 WHERE id = $1 AND user_id = $2 RETURNING month', [id, uid, amount]);
  if (!rows[0]) throw notFound('Budget');
  await checkBudgetAlerts(uid, rows[0].month, req.user!.currency).catch(console.error);
  res.json({ budget: (await getBudgets(uid, rows[0].month)).find((b) => b.id === id) });
});

router.delete('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query('DELETE FROM budgets WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Budget');
  res.status(204).end();
});

/** Copy last month's budgets into this month (skipping ones that already exist). */
router.post('/copy-previous', async (req, res) => {
  const uid = userId(req);
  const { month } = parse(z.object({ month: monthStr }), req.body);
  const { rowCount } = await query(
    `INSERT INTO budgets (user_id, category_id, month, amount)
     SELECT user_id, category_id, $3, amount FROM budgets WHERE user_id = $1 AND month = $2
     ON CONFLICT DO NOTHING`,
    [uid, shiftMonth(month, -1), month],
  );
  await checkBudgetAlerts(uid, month, req.user!.currency).catch(console.error);
  res.json({ copied: rowCount, budgets: await getBudgets(uid, month) });
});

export default router;
