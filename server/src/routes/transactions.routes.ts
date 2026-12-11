import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, userId } from '../middleware/auth.js';
import { dateStr, idParam, money, parse } from '../middleware/validate.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { checkBudgetAlerts, checkUnusualExpense } from '../services/alerts.js';

const router = Router();
router.use(requireAuth);

const txSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: money,
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  description: z.string().trim().max(255).default(''),
  date: dateStr,
});

const listSchema = z.object({
  type: z.enum(['income', 'expense']).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  from: dateStr.optional(),
  to: dateStr.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).default('date_desc'),
});

// Whitelisted ORDER BY clauses — sort input is never interpolated directly into SQL.
const SORTS = {
  date_desc: 't.date DESC, t.id DESC',
  date_asc: 't.date ASC, t.id ASC',
  amount_desc: 't.amount DESC, t.id DESC',
  amount_asc: 't.amount ASC, t.id ASC',
} as const;

const SELECT_TX = `SELECT t.id, t.type, t.amount, t.description, t.date, t.category_id AS "categoryId",
  c.name AS "categoryName", c.color AS "categoryColor", c.icon AS "categoryIcon", t.created_at AS "createdAt"
  FROM transactions t LEFT JOIN categories c ON c.id = t.category_id`;

/** Build a WHERE clause from filters with numbered parameters. */
function buildFilters(uid: number, f: z.infer<typeof listSchema>) {
  const where = ['t.user_id = $1'];
  const params: unknown[] = [uid];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (f.type) add('t.type = ?', f.type);
  if (f.categoryId) add('t.category_id = ?', f.categoryId);
  if (f.from) add('t.date >= ?', f.from);
  if (f.to) add('t.date <= ?', f.to);
  if (f.search) add('t.description ILIKE ?', `%${f.search.replace(/[%_\\]/g, '\\$&')}%`);
  return { where: where.join(' AND '), params };
}

/** A category must exist, belong to this user and match the transaction type. */
async function assertCategory(uid: number, categoryId: number | null | undefined, type: string) {
  if (!categoryId) return;
  const { rows } = await query('SELECT type FROM categories WHERE id = $1 AND user_id = $2', [categoryId, uid]);
  if (!rows[0]) throw new HttpError(400, 'Category not found', { categoryId: 'Category not found' });
  if (rows[0].type !== type) {
    throw new HttpError(400, `This is an ${rows[0].type} category`, { categoryId: `Choose an ${type} category` });
  }
}

router.get('/', async (req, res) => {
  const f = parse(listSchema, req.query);
  const { where, params } = buildFilters(userId(req), f);
  const offset = (f.page - 1) * f.pageSize;

  const [list, totals] = await Promise.all([
    query(`${SELECT_TX} WHERE ${where} ORDER BY ${SORTS[f.sort]} LIMIT ${f.pageSize} OFFSET ${offset}`, params),
    query(
      `SELECT COUNT(*)::int AS count,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0)::float AS income,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0)::float AS expense
       FROM transactions t WHERE ${where}`,
      params,
    ),
  ]);
  const t = totals.rows[0];
  res.json({
    transactions: list.rows,
    pagination: { page: f.page, pageSize: f.pageSize, total: t.count, totalPages: Math.max(1, Math.ceil(t.count / f.pageSize)) },
    totals: { income: t.income, expense: t.expense },
  });
});

/** CSV export of the filtered list (no pagination). */
router.get('/export', async (req, res) => {
  const f = parse(listSchema, req.query);
  const { where, params } = buildFilters(userId(req), f);
  const { rows } = await query(`${SELECT_TX} WHERE ${where} ORDER BY ${SORTS[f.sort]} LIMIT 50000`, params);
  // Escape quotes and neutralise spreadsheet formulas (CSV injection).
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [
    ['Date', 'Type', 'Category', 'Description', 'Amount'].join(','),
    ...rows.map((r) => [r.date, r.type, r.categoryName ?? 'Uncategorized', r.description, r.amount.toFixed(2)].map(cell).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
  res.send(lines.join('\n'));
});

router.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rows } = await query(`${SELECT_TX} WHERE t.id = $1 AND t.user_id = $2`, [id, userId(req)]);
  if (!rows[0]) throw notFound('Transaction');
  res.json({ transaction: rows[0] });
});

router.post('/', async (req, res) => {
  const uid = userId(req);
  const data = parse(txSchema, req.body);
  await assertCategory(uid, data.categoryId, data.type);
  const { rows } = await query(
    `INSERT INTO transactions (user_id, category_id, type, amount, description, date)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [uid, data.categoryId ?? null, data.type, data.amount, data.description, data.date],
  );
  const created = (await query(`${SELECT_TX} WHERE t.id = $1`, [rows[0].id])).rows[0];
  await runAlerts(uid, req.user!.currency, created);
  res.status(201).json({ transaction: created });
});

router.put('/:id', async (req, res) => {
  const uid = userId(req);
  const { id } = parse(idParam, req.params);
  const data = parse(txSchema, req.body);
  await assertCategory(uid, data.categoryId, data.type);
  const { rowCount } = await query(
    `UPDATE transactions SET category_id = $3, type = $4, amount = $5, description = $6, date = $7
     WHERE id = $1 AND user_id = $2`,
    [id, uid, data.categoryId ?? null, data.type, data.amount, data.description, data.date],
  );
  if (!rowCount) throw notFound('Transaction');
  const updated = (await query(`${SELECT_TX} WHERE t.id = $1`, [id])).rows[0];
  await runAlerts(uid, req.user!.currency, updated);
  res.json({ transaction: updated });
});

router.delete('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Transaction');
  res.status(204).end();
});

async function runAlerts(uid: number, currency: string, tx: { id: number; amount: number; categoryId: number | null; type: string; date: string }) {
  if (tx.type !== 'expense') return;
  // Alerts are a side effect: never fail the user's request because of them.
  try {
    await checkBudgetAlerts(uid, tx.date.slice(0, 7), currency);
    await checkUnusualExpense(uid, { id: tx.id, amount: tx.amount, category_id: tx.categoryId, type: tx.type }, currency);
  } catch (err) {
    console.error('Alert check failed', err);
  }
}

export default router;
