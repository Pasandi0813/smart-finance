/**
 * Creates (or resets) a demo account with ~6 months of realistic data.
 *   npm run seed
 * Login: demo@smartfinance.app / Demo1234
 */
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query, withTransaction } from './pool.js';
import { migrate } from './migrate.js';
import { createDefaultCategories } from '../services/defaultCategories.js';
import { checkBudgetAlerts } from '../services/alerts.js';
import { currentMonth, daysInMonth, shiftMonth, todayISO } from '../utils/dates.js';

const EMAIL = 'demo@smartfinance.app';
const PASSWORD = 'Demo1234';

// Deterministic pseudo-random generator so the demo data is the same every time.
let s = 42;
const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) / 10) * 10;

export const DEMO_EMAIL = EMAIL;

/** Create the demo account only if it doesn't exist yet (used on server start when SEED_DEMO=true). */
export async function ensureDemoAccount() {
  const { rowCount } = await query('SELECT 1 FROM users WHERE email = $1', [EMAIL]);
  if (!rowCount) await seed();
}

export async function seed() {
  await migrate(false);
  await pool.query('DELETE FROM users WHERE email = $1', [EMAIL]);

  await withTransaction(async (client) => {
    const hash = await bcrypt.hash(PASSWORD, 12);
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash, currency) VALUES ('Demo User', $1, $2, 'LKR') RETURNING id`,
      [EMAIL, hash],
    );
    const uid = rows[0].id;
    await createDefaultCategories(client, uid);
    const cats = (await client.query('SELECT id, name FROM categories WHERE user_id = $1', [uid])).rows;
    const cat = (name: string) => cats.find((c) => c.name === name)!.id;

    const tx: [string, string, number, string, string][] = []; // type, category, amount, description, date
    const today = todayISO();
    const thisMonth = currentMonth();

    for (let i = 5; i >= 0; i--) {
      const m = shiftMonth(thisMonth, -i);
      const d = (day: number) => `${m}-${String(Math.min(day, daysInMonth(m))).padStart(2, '0')}`;
      tx.push(['income', 'Salary', 185000, 'Monthly salary', d(1)]);
      if (rand() > 0.4) tx.push(['income', 'Freelance', between(15000, 45000), 'Freelance web project', d(12 + Math.floor(rand() * 10))]);
      tx.push(['expense', 'Housing & Rent', 55000, 'Apartment rent', d(2)]);
      tx.push(['expense', 'Utilities', between(6500, 9500), 'Electricity bill (CEB)', d(8)]);
      tx.push(['expense', 'Utilities', between(1800, 2600), 'Water bill', d(9)]);
      tx.push(['expense', 'Bills & Subscriptions', 3490, 'Mobile & internet plan', d(5)]);
      tx.push(['expense', 'Bills & Subscriptions', 1650, 'Streaming subscription', d(15)]);
      tx.push(['expense', 'Education', 7500, 'Online course', d(10)]);
      // Groceries & food weekly, transport frequently
      for (let w = 0; w < 4; w++) {
        tx.push(['expense', 'Food & Dining', between(6000, 9500), 'Weekly groceries — Keells', d(3 + w * 7)]);
        tx.push(['expense', 'Food & Dining', between(1200, 4200), ['Lunch with friends', 'Kottu night', 'Pizza delivery', 'Café'][w], d(5 + w * 7)]);
        tx.push(['expense', 'Transport', between(1500, 3200), ['PickMe rides', 'Fuel', 'Bus & train pass', 'Uber'][w], d(4 + w * 7)]);
      }
      tx.push(['expense', 'Entertainment', between(2500, 7000), 'Movie & dinner', d(20)]);
      tx.push(['expense', 'Shopping', between(5000, 16000), 'Clothing', d(18)]);
      if (rand() > 0.5) tx.push(['expense', 'Health', between(2500, 8000), 'Pharmacy', d(14)]);
    }
    // The current month has a shopping spike so insights have something interesting to say.
    tx.push(['expense', 'Shopping', 28500, 'New headphones', `${thisMonth}-${today.slice(8, 10)}`]);

    const valid = tx.filter((t) => t[4] <= today);
    // One multi-row INSERT instead of one query per row (much faster over a network).
    const params: unknown[] = [];
    const rowsSql = valid.map(([type, category, amount, description, date], i) => {
      params.push(uid, cat(category), type, amount, description, date);
      const b = i * 6;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6})`;
    });
    await client.query(
      `INSERT INTO transactions (user_id, category_id, type, amount, description, date) VALUES ${rowsSql.join(', ')}`,
      params,
    );

    // Budgets for the current and previous month
    for (const m of [shiftMonth(thisMonth, -1), thisMonth]) {
      for (const [name, amount] of [[null, 150000], ['Food & Dining', 40000], ['Transport', 12000], ['Shopping', 20000], ['Entertainment', 8000]] as const) {
        await client.query('INSERT INTO budgets (user_id, category_id, month, amount) VALUES ($1, $2, $3, $4)', [uid, name ? cat(name) : null, m, amount]);
      }
    }

    // Savings goals
    const goals: [string, number, number, string | null, string][] = [
      ['Emergency fund', 300000, 145000, `${shiftMonth(thisMonth, 8)}-01`, '#10b981'],
      ['New laptop', 250000, 90000, `${shiftMonth(thisMonth, 5)}-01`, '#6366f1'],
      ['Trip to Ella', 60000, 60000, null, '#f59e0b'],
    ];
    for (const [name, target, current, deadline, color] of goals) {
      const g = await client.query(
        'INSERT INTO savings_goals (user_id, name, target_amount, current_amount, deadline, color) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [uid, name, target, current, deadline, color],
      );
      await client.query('INSERT INTO goal_contributions (goal_id, amount, note) VALUES ($1, $2, $3)', [g.rows[0].id, current, 'Initial savings']);
    }
    await client.query(
      `INSERT INTO notifications (user_id, type, severity, title, message, dedupe_key) VALUES
       ($1, 'goal_reached', 'success', 'Goal reached: Trip to Ella 🎉', 'Congratulations! You saved the full LKR 60,000 for "Trip to Ella".', 'seed-goal')`,
      [uid],
    );
    console.log(`Inserted ${valid.length} transactions.`);
    return uid;
  }).then(async (uid) => {
    await checkBudgetAlerts(uid, currentMonth());
  });

  console.log(`✔ Demo account ready → ${EMAIL} / ${PASSWORD}`);
}

// Run directly: `npm run seed`
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
