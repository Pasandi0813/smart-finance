import { query } from '../db/pool.js';
import { daysInMonth, monthRange, round2, shiftMonth, todayISO, currentMonth } from '../utils/dates.js';

/** Income, expenses, net and savings rate for one month, compared with the previous month. */
export async function monthSummary(uid: number, month: string) {
  const prev = shiftMonth(month, -1);
  const { rows } = await query<{ month: string; income: number; expense: number; count: number }>(
    `SELECT to_char(date, 'YYYY-MM') AS month,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0)::float AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0)::float AS expense,
            COUNT(*)::int AS count
     FROM transactions WHERE user_id = $1 AND date >= $2 AND date < $3
     GROUP BY 1`,
    [uid, monthRange(prev).start, monthRange(month).end],
  );
  const pick = (m: string) => rows.find((r) => r.month === m) ?? { income: 0, expense: 0, count: 0 };
  const cur = pick(month);
  const old = pick(prev);
  const change = (a: number, b: number) => (b === 0 ? null : Math.round(((a - b) / b) * 1000) / 10);
  const net = round2(cur.income - cur.expense);
  return {
    month,
    income: round2(cur.income),
    expense: round2(cur.expense),
    net,
    savingsRate: cur.income > 0 ? Math.round((net / cur.income) * 1000) / 10 : null,
    transactionCount: cur.count,
    previous: { income: round2(old.income), expense: round2(old.expense), net: round2(old.income - old.expense) },
    change: { income: change(cur.income, old.income), expense: change(cur.expense, old.expense) },
  };
}

/** Income vs expense per month for the last `months` months (zero-filled). */
export async function monthlyTrend(uid: number, endMonth: string, months = 6) {
  const startMonth = shiftMonth(endMonth, -(months - 1));
  const { rows } = await query<{ month: string; income: number; expense: number }>(
    `SELECT to_char(date, 'YYYY-MM') AS month,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0)::float AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0)::float AS expense
     FROM transactions WHERE user_id = $1 AND date >= $2 AND date < $3 GROUP BY 1`,
    [uid, monthRange(startMonth).start, monthRange(endMonth).end],
  );
  return Array.from({ length: months }, (_, i) => {
    const m = shiftMonth(startMonth, i);
    const r = rows.find((x) => x.month === m);
    const income = round2(r?.income ?? 0);
    const expense = round2(r?.expense ?? 0);
    return { month: m, income, expense, net: round2(income - expense) };
  });
}

/** Spending (or income) per category for a month, with percentage share. */
export async function categoryBreakdown(uid: number, month: string, type: 'income' | 'expense' = 'expense') {
  const { start, end } = monthRange(month);
  const { rows } = await query<{ categoryId: number | null; name: string; color: string; icon: string; total: number; count: number }>(
    `SELECT c.id AS "categoryId", COALESCE(c.name, 'Uncategorized') AS name,
            COALESCE(c.color, '#94a3b8') AS color, COALESCE(c.icon, 'tag') AS icon,
            SUM(t.amount)::float AS total, COUNT(*)::int AS count
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND t.type = $2 AND t.date >= $3 AND t.date < $4
     GROUP BY c.id, c.name, c.color, c.icon ORDER BY total DESC`,
    [uid, type, start, end],
  );
  const sum = rows.reduce((s, r) => s + r.total, 0);
  return rows.map((r) => ({ ...r, total: round2(r.total), percent: sum ? Math.round((r.total / sum) * 1000) / 10 : 0 }));
}

/** Expense per day in the month plus a running cumulative total (for the "pace" chart). */
export async function dailySpending(uid: number, month: string) {
  const { start, end } = monthRange(month);
  const { rows } = await query<{ day: number; total: number }>(
    `SELECT EXTRACT(DAY FROM date)::int AS day, SUM(amount)::float AS total
     FROM transactions WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date < $3 GROUP BY 1`,
    [uid, start, end],
  );
  let cumulative = 0;
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const total = round2(rows.find((r) => r.day === i + 1)?.total ?? 0);
    cumulative = round2(cumulative + total);
    return { day: i + 1, total, cumulative };
  });
}

/**
 * Month-end spending forecast.
 * A straight line (spent ÷ days × month length) badly overestimates when big fixed costs
 * like rent are paid early in the month. Instead we learn the user's own pattern: in the last
 * 3 months, what fraction of the month's spending had happened by this day? Then
 * projected = spentSoFar ÷ thatFraction. Falls back to the linear method without history.
 */
export async function forecastMonthEnd(uid: number, month: string, spentSoFar: number) {
  const total = daysInMonth(month);
  if (month !== currentMonth()) return { daysElapsed: total, daysInMonth: total, projected: spentSoFar, method: 'actual' as const };
  const daysElapsed = Number(todayISO().slice(8, 10));
  const linear = round2((spentSoFar / daysElapsed) * total);

  const { rows } = await query<{ partial: number; full: number }>(
    `SELECT COALESCE(SUM(amount) FILTER (WHERE EXTRACT(DAY FROM date) <= $4), 0)::float AS partial,
            COALESCE(SUM(amount), 0)::float AS full
     FROM transactions WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date < $3`,
    [uid, monthRange(shiftMonth(month, -3)).start, monthRange(month).start, daysElapsed],
  );
  const { partial, full } = rows[0];
  const fraction = full > 0 ? partial / full : 0;
  if (fraction < 0.05 || spentSoFar === 0) return { daysElapsed, daysInMonth: total, projected: linear, method: 'linear' as const };
  return { daysElapsed, daysInMonth: total, projected: round2(Math.max(spentSoFar, spentSoFar / fraction)), method: 'pattern' as const };
}

/** Largest single expenses of the month. */
export async function topExpenses(uid: number, month: string, limit = 5) {
  const { start, end } = monthRange(month);
  const { rows } = await query(
    `SELECT t.id, t.amount, t.description, t.date, COALESCE(c.name, 'Uncategorized') AS "categoryName", c.color AS "categoryColor"
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND t.type = 'expense' AND t.date >= $2 AND t.date < $3
     ORDER BY t.amount DESC LIMIT $4`,
    [uid, start, end, limit],
  );
  return rows;
}
