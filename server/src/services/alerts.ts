import { query } from '../db/pool.js';
import { monthRange, round2 } from '../utils/dates.js';

type Severity = 'info' | 'warning' | 'danger' | 'success';

/**
 * Insert a notification once. The (user_id, dedupe_key) unique constraint plus
 * ON CONFLICT DO NOTHING means the same alert can never be created twice.
 */
export async function notify(
  userId: number,
  n: { type: string; severity: Severity; title: string; message: string; dedupeKey?: string },
) {
  await query(
    `INSERT INTO notifications (user_id, type, severity, title, message, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (user_id, dedupe_key) DO NOTHING`,
    [userId, n.type, n.severity, n.title, n.message, n.dedupeKey ?? null],
  );
}

const fmt = (n: number, currency: string) =>
  `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Smart budget alerts. Run after any change to expenses or budgets in a month.
 * - ≥ 80 % of a budget used → warning
 * - ≥ 100 % → danger
 * The dedupe key contains the budget amount, so raising a budget re-arms its alerts.
 */
export async function checkBudgetAlerts(userId: number, month: string, currency = 'LKR') {
  const { start, end } = monthRange(month);
  const { rows } = await query<{ id: number; amount: number; category_id: number | null; name: string | null; spent: number }>(
    `SELECT b.id, b.amount, b.category_id, c.name,
            COALESCE((SELECT SUM(t.amount) FROM transactions t
                      WHERE t.user_id = b.user_id AND t.type = 'expense'
                        AND t.date >= $2 AND t.date < $3
                        AND (b.category_id IS NULL OR t.category_id = b.category_id)), 0) AS spent
     FROM budgets b LEFT JOIN categories c ON c.id = b.category_id
     WHERE b.user_id = $1 AND b.month = $4`,
    [userId, start, end, month],
  );

  for (const b of rows) {
    const pct = (b.spent / b.amount) * 100;
    const label = b.name ? `${b.name} budget` : 'overall monthly budget';
    if (pct >= 100) {
      await notify(userId, {
        type: 'budget_exceeded',
        severity: 'danger',
        title: `Budget exceeded: ${b.name ?? 'Overall'}`,
        message: `You've spent ${fmt(b.spent, currency)} of your ${fmt(b.amount, currency)} ${label} for ${month} (${Math.round(pct)}%).`,
        dedupeKey: `budget:${b.id}:${b.amount}:100`,
      });
    } else if (pct >= 80) {
      await notify(userId, {
        type: 'budget_warning',
        severity: 'warning',
        title: `Approaching limit: ${b.name ?? 'Overall'}`,
        message: `You've used ${Math.round(pct)}% of your ${label} for ${month}. ${fmt(round2(b.amount - b.spent), currency)} left.`,
        dedupeKey: `budget:${b.id}:${b.amount}:80`,
      });
    }
  }
}

/**
 * Unusual-spending alert: flags an expense more than 3× the user's average in that
 * category (needs at least 5 earlier expenses there to have a meaningful average).
 */
export async function checkUnusualExpense(
  userId: number,
  tx: { id: number; amount: number; category_id: number | null; type: string },
  currency = 'LKR',
) {
  if (tx.type !== 'expense' || !tx.category_id) return;
  const { rows } = await query<{ avg: number | null; n: number; name: string }>(
    `SELECT AVG(t.amount)::float AS avg, COUNT(*)::int AS n, c.name
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND t.category_id = $2 AND t.id <> $3 AND t.type = 'expense'
     GROUP BY c.name`,
    [userId, tx.category_id, tx.id],
  );
  const stats = rows[0];
  if (!stats || stats.n < 5 || !stats.avg) return;
  if (tx.amount > stats.avg * 3) {
    await notify(userId, {
      type: 'unusual_expense',
      severity: 'info',
      title: `Unusually large ${stats.name} expense`,
      message: `${fmt(tx.amount, currency)} is about ${(tx.amount / stats.avg).toFixed(1)}× your usual ${stats.name} spend (${fmt(round2(stats.avg), currency)}).`,
      dedupeKey: `unusual:${tx.id}`,
    });
  }
}
