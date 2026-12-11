import { query } from '../db/pool.js';
import { monthRange, round2 } from '../utils/dates.js';

/** Budgets for a month, each with how much has actually been spent against it. */
export async function getBudgets(uid: number, month: string) {
  const { start, end } = monthRange(month);
  const { rows } = await query(
    `SELECT b.id, b.month, b.amount, b.category_id AS "categoryId",
            c.name AS "categoryName", c.color AS "categoryColor", c.icon AS "categoryIcon",
            COALESCE((SELECT SUM(t.amount) FROM transactions t
                      WHERE t.user_id = b.user_id AND t.type = 'expense' AND t.date >= $3 AND t.date < $4
                        AND (b.category_id IS NULL OR t.category_id = b.category_id)), 0)::float AS spent
     FROM budgets b LEFT JOIN categories c ON c.id = b.category_id
     WHERE b.user_id = $1 AND b.month = $2
     ORDER BY b.category_id IS NOT NULL, c.name`,
    [uid, month, start, end],
  );
  return rows.map((b) => {
    const percent = Math.round((b.spent / b.amount) * 1000) / 10;
    return {
      ...b,
      remaining: round2(b.amount - b.spent),
      percent,
      status: percent >= 100 ? 'exceeded' : percent >= 80 ? 'warning' : 'ok',
    };
  });
}
