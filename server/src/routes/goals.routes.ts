import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth, userId } from '../middleware/auth.js';
import { dateStr, hexColor, idParam, money, parse } from '../middleware/validate.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { notify } from '../services/alerts.js';
import { round2, todayISO } from '../utils/dates.js';

const router = Router();
router.use(requireAuth);

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  targetAmount: money,
  deadline: dateStr.nullable().optional(),
  color: hexColor.default('#10b981'),
});

/** Adds progress %, remaining amount and how much to save per month to hit the deadline. */
function decorate(g: any) {
  const remaining = Math.max(0, round2(g.targetAmount - g.currentAmount));
  const percent = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 1000) / 10);
  let monthlyNeeded: number | null = null;
  let monthsLeft: number | null = null;
  if (g.deadline && remaining > 0) {
    const today = new Date(todayISO());
    const due = new Date(g.deadline);
    monthsLeft = Math.max(0, (due.getFullYear() - today.getFullYear()) * 12 + (due.getMonth() - today.getMonth()));
    monthlyNeeded = round2(remaining / Math.max(1, monthsLeft));
  }
  const overdue = !!g.deadline && remaining > 0 && g.deadline < todayISO();
  return { ...g, remaining, percent, completed: remaining === 0, monthsLeft, monthlyNeeded, overdue };
}

const SELECT_GOAL = `SELECT id, name, target_amount AS "targetAmount", current_amount AS "currentAmount",
  deadline, color, created_at AS "createdAt" FROM savings_goals`;

router.get('/', async (req, res) => {
  const { rows } = await query(`${SELECT_GOAL} WHERE user_id = $1 ORDER BY created_at DESC`, [userId(req)]);
  res.json({ goals: rows.map(decorate) });
});

router.post('/', async (req, res) => {
  const data = parse(goalSchema, req.body);
  const { rows } = await query(
    `INSERT INTO savings_goals (user_id, name, target_amount, deadline, color) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId(req), data.name, data.targetAmount, data.deadline ?? null, data.color],
  );
  const goal = (await query(`${SELECT_GOAL} WHERE id = $1`, [rows[0].id])).rows[0];
  res.status(201).json({ goal: decorate(goal) });
});

router.put('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const data = parse(goalSchema, req.body);
  const { rowCount } = await query(
    `UPDATE savings_goals SET name = $3, target_amount = $4, deadline = $5, color = $6 WHERE id = $1 AND user_id = $2`,
    [id, userId(req), data.name, data.targetAmount, data.deadline ?? null, data.color],
  );
  if (!rowCount) throw notFound('Goal');
  const goal = (await query(`${SELECT_GOAL} WHERE id = $1`, [id])).rows[0];
  res.json({ goal: decorate(goal) });
});

router.delete('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const { rowCount } = await query('DELETE FROM savings_goals WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!rowCount) throw notFound('Goal');
  res.status(204).end();
});

router.get('/:id/contributions', async (req, res) => {
  const { id } = parse(idParam, req.params);
  const owner = await query('SELECT 1 FROM savings_goals WHERE id = $1 AND user_id = $2', [id, userId(req)]);
  if (!owner.rowCount) throw notFound('Goal');
  const { rows } = await query(
    'SELECT id, amount, note, created_at AS "createdAt" FROM goal_contributions WHERE goal_id = $1 ORDER BY created_at DESC',
    [id],
  );
  res.json({ contributions: rows });
});

/** Add money to a goal (positive) or withdraw from it (negative). */
router.post('/:id/contributions', async (req, res) => {
  const uid = userId(req);
  const { id } = parse(idParam, req.params);
  const data = parse(
    z.object({
      amount: z.coerce.number().refine((n) => n !== 0 && Math.abs(n) <= 9_999_999_999, 'Enter a non-zero amount').transform(round2),
      note: z.string().trim().max(255).default(''),
    }),
    req.body,
  );

  const goal = await withTransaction(async (client) => {
    // FOR UPDATE locks the row so two simultaneous contributions can't overwrite each other.
    const { rows } = await client.query(
      'SELECT target_amount, current_amount FROM savings_goals WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [id, uid],
    );
    if (!rows[0]) throw notFound('Goal');
    const next = round2(rows[0].current_amount + data.amount);
    if (next < 0) throw new HttpError(400, 'You cannot withdraw more than is saved', { amount: 'Exceeds saved amount' });
    await client.query('UPDATE savings_goals SET current_amount = $2 WHERE id = $1', [id, next]);
    await client.query('INSERT INTO goal_contributions (goal_id, amount, note) VALUES ($1, $2, $3)', [id, data.amount, data.note]);
    return decorate((await client.query(`${SELECT_GOAL} WHERE id = $1`, [id])).rows[0]);
  });

  if (goal.completed) {
    await notify(uid, {
      type: 'goal_reached',
      severity: 'success',
      title: `Goal reached: ${goal.name} 🎉`,
      message: `Congratulations! You've saved the full ${req.user!.currency} ${goal.targetAmount.toLocaleString('en-US')} for "${goal.name}".`,
      dedupeKey: `goal:${goal.id}:${goal.targetAmount}`,
    });
  }
  res.status(201).json({ goal });
});

export default router;
