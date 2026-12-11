import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, userId } from '../middleware/auth.js';
import { monthStr, parse } from '../middleware/validate.js';
import { currentMonth } from '../utils/dates.js';
import { categoryBreakdown, dailySpending, forecastMonthEnd, monthSummary, monthlyTrend, topExpenses } from '../services/analytics.js';
import { getBudgets } from '../services/budgets.js';
import { getInsights } from '../services/insights.js';
import { query } from '../db/pool.js';

const router = Router();
router.use(requireAuth);

const monthQuery = z.object({ month: monthStr.default(() => currentMonth()) });

/** Everything the dashboard needs in one request (fewer round trips = faster page load). */
router.get('/dashboard', async (req, res) => {
  const uid = userId(req);
  const { month } = parse(monthQuery, req.query);
  const [summary, trend, categories, daily, budgets, recent, goals] = await Promise.all([
    monthSummary(uid, month),
    monthlyTrend(uid, month, 6),
    categoryBreakdown(uid, month, 'expense'),
    dailySpending(uid, month),
    getBudgets(uid, month),
    query(
      `SELECT t.id, t.type, t.amount, t.description, t.date, c.name AS "categoryName", c.color AS "categoryColor", c.icon AS "categoryIcon"
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = $1 ORDER BY t.date DESC, t.id DESC LIMIT 6`,
      [uid],
    ),
    query(
      `SELECT id, name, target_amount AS "targetAmount", current_amount AS "currentAmount", color, deadline
       FROM savings_goals WHERE user_id = $1 ORDER BY (current_amount >= target_amount), created_at DESC LIMIT 4`,
      [uid],
    ),
  ]);
  res.json({
    month,
    summary,
    forecast: await forecastMonthEnd(uid, month, summary.expense),
    trend,
    categories,
    daily,
    budgets,
    recentTransactions: recent.rows,
    goals: goals.rows,
  });
});

router.get('/summary', async (req, res) => {
  const { month } = parse(monthQuery, req.query);
  res.json(await monthSummary(userId(req), month));
});

router.get('/trend', async (req, res) => {
  const { month, months } = parse(monthQuery.extend({ months: z.coerce.number().int().min(2).max(24).default(6) }), req.query);
  res.json({ trend: await monthlyTrend(userId(req), month, months) });
});

router.get('/categories', async (req, res) => {
  const { month, type } = parse(monthQuery.extend({ type: z.enum(['income', 'expense']).default('expense') }), req.query);
  res.json({ categories: await categoryBreakdown(userId(req), month, type) });
});

router.get('/daily', async (req, res) => {
  const { month } = parse(monthQuery, req.query);
  res.json({ daily: await dailySpending(userId(req), month) });
});

router.get('/top-expenses', async (req, res) => {
  const { month } = parse(monthQuery, req.query);
  res.json({ expenses: await topExpenses(userId(req), month, 10) });
});

/** AI-powered (or rule-based fallback) spending insights. */
router.get('/insights', async (req, res) => {
  const { month, refresh } = parse(monthQuery.extend({ refresh: z.enum(['true', 'false']).optional() }), req.query);
  res.json(await getInsights(userId(req), month, req.user!.currency, refresh === 'true'));
});

export default router;
