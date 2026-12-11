import type pg from 'pg';

/** Every new account starts with these categories so the app is useful immediately. */
export const DEFAULT_CATEGORIES = [
  { name: 'Food & Dining', type: 'expense', color: '#f97316', icon: 'utensils' },
  { name: 'Transport', type: 'expense', color: '#3b82f6', icon: 'car' },
  { name: 'Housing & Rent', type: 'expense', color: '#8b5cf6', icon: 'home' },
  { name: 'Utilities', type: 'expense', color: '#eab308', icon: 'zap' },
  { name: 'Shopping', type: 'expense', color: '#ec4899', icon: 'shopping-bag' },
  { name: 'Health', type: 'expense', color: '#ef4444', icon: 'heart-pulse' },
  { name: 'Entertainment', type: 'expense', color: '#14b8a6', icon: 'film' },
  { name: 'Education', type: 'expense', color: '#6366f1', icon: 'graduation-cap' },
  { name: 'Bills & Subscriptions', type: 'expense', color: '#64748b', icon: 'receipt' },
  { name: 'Other', type: 'expense', color: '#94a3b8', icon: 'tag' },
  { name: 'Salary', type: 'income', color: '#10b981', icon: 'briefcase' },
  { name: 'Freelance', type: 'income', color: '#06b6d4', icon: 'laptop' },
  { name: 'Investments', type: 'income', color: '#84cc16', icon: 'trending-up' },
  { name: 'Gifts', type: 'income', color: '#f43f5e', icon: 'gift' },
  { name: 'Other Income', type: 'income', color: '#a3a3a3', icon: 'plus-circle' },
] as const;

export async function createDefaultCategories(client: pg.PoolClient, userId: number) {
  const values: unknown[] = [];
  const placeholders = DEFAULT_CATEGORIES.map((c, i) => {
    values.push(userId, c.name, c.type, c.color, c.icon);
    const b = i * 5;
    return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`;
  });
  await client.query(
    `INSERT INTO categories (user_id, name, type, color, icon) VALUES ${placeholders.join(', ')}`,
    values,
  );
}
