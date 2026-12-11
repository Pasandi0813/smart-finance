import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { categoryBreakdown, forecastMonthEnd, monthSummary, monthlyTrend } from './analytics.js';
import { getBudgets } from './budgets.js';
import { monthLabel, round2, shiftMonth } from '../utils/dates.js';

export interface Insight {
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
}

export interface InsightsResult {
  month: string;
  source: 'ai' | 'rules';
  summary: string;
  insights: Insight[];
  facts: Awaited<ReturnType<typeof collectFacts>>;
  generatedAt: string;
}

/**
 * Step 1 — gather aggregated numbers only. Raw transaction descriptions are never
 * sent to the AI provider, which keeps personal details private.
 */
export async function collectFacts(uid: number, month: string) {
  const prev = shiftMonth(month, -1);
  const [summary, categories, prevCategories, budgets, trend, goalsRes] = await Promise.all([
    monthSummary(uid, month),
    categoryBreakdown(uid, month, 'expense'),
    categoryBreakdown(uid, prev, 'expense'),
    getBudgets(uid, month),
    monthlyTrend(uid, prev, 3),
    query(`SELECT name, target_amount::float AS target, current_amount::float AS current, deadline
           FROM savings_goals WHERE user_id = $1 AND current_amount < target_amount`, [uid]),
  ]);

  const categoryChanges = categories.map((c) => {
    const before = prevCategories.find((p) => p.name === c.name)?.total ?? 0;
    return { name: c.name, current: c.total, previous: before, sharePercent: c.percent, changePercent: before ? Math.round(((c.total - before) / before) * 100) : null };
  });
  const overall = budgets.find((b) => b.categoryId === null);
  const avgNetLast3 = round2(trend.reduce((s, t) => s + t.net, 0) / trend.length);

  return {
    month,
    income: summary.income,
    expense: summary.expense,
    net: summary.net,
    savingsRate: summary.savingsRate,
    previousMonth: summary.previous,
    transactionCount: summary.transactionCount,
    forecast: await forecastMonthEnd(uid, month, summary.expense),
    categories: categoryChanges,
    budgets: budgets.map((b) => ({ name: b.categoryName ?? 'Overall', limit: b.amount, spent: b.spent, percent: b.percent })),
    overallBudget: overall ? { limit: overall.amount, spent: overall.spent } : null,
    averageMonthlyNetLast3: avgNetLast3,
    goals: goalsRes.rows.map((g) => ({ name: g.name, remaining: round2(g.target - g.current), deadline: g.deadline })),
  };
}

type Facts = Awaited<ReturnType<typeof collectFacts>>;
const money = (n: number, cur: string) => `${cur} ${Math.round(n).toLocaleString('en-US')}`;

/** Step 2a — deterministic rule engine. Always available, no API key needed. */
export function ruleBasedInsights(f: Facts, currency: string): { summary: string; insights: Insight[] } {
  const out: Insight[] = [];
  if (f.transactionCount === 0) {
    return {
      summary: `No transactions recorded for ${monthLabel(f.month)} yet.`,
      insights: [{ severity: 'info', title: 'Start tracking', message: 'Add your income and expenses for this month to unlock personalised insights.' }],
    };
  }

  // Savings rate
  if (f.income > 0 && f.savingsRate !== null) {
    if (f.savingsRate < 0) out.push({ severity: 'danger', title: 'Spending more than you earn', message: `Expenses exceed income by ${money(-f.net, currency)} this month. Review your largest categories below to find cuts.` });
    else if (f.savingsRate < 10) out.push({ severity: 'warning', title: 'Low savings rate', message: `You're saving ${f.savingsRate}% of income. A common target is 20%; try trimming one discretionary category.` });
    else if (f.savingsRate >= 20) out.push({ severity: 'success', title: 'Healthy savings rate', message: `You're saving ${f.savingsRate}% of your income — above the 20% guideline. Consider moving the surplus into a savings goal.` });
    else out.push({ severity: 'info', title: 'Savings on track', message: `You're saving ${f.savingsRate}% of income. Getting to 20% would mean saving about ${money(f.income * 0.2 - f.net, currency)} more.` });
  } else if (f.income === 0 && f.expense > 0) {
    out.push({ severity: 'info', title: 'No income recorded', message: 'Record your income for this month so savings rate and forecasts are accurate.' });
  }

  // Category jumps vs last month (ignore tiny categories)
  const big = f.categories
    .filter((c) => c.changePercent !== null && c.changePercent >= 25 && c.current - c.previous >= f.expense * 0.05)
    .sort((a, b) => b.current - b.previous - (a.current - a.previous))
    .slice(0, 2);
  for (const c of big) {
    out.push({ severity: 'warning', title: `${c.name} up ${c.changePercent}%`, message: `You spent ${money(c.current, currency)} on ${c.name}, compared with ${money(c.previous, currency)} last month (+${money(c.current - c.previous, currency)}).` });
  }
  // A drop is only meaningful once the month is over (mid-month every category looks "down").
  const monthComplete = f.forecast.daysElapsed >= f.forecast.daysInMonth;
  const drop = monthComplete && f.categories.find((c) => c.changePercent !== null && c.changePercent <= -25 && c.previous - c.current >= f.expense * 0.05);
  if (drop) out.push({ severity: 'success', title: `${drop.name} down ${Math.abs(drop.changePercent!)}%`, message: `Nice — you cut ${drop.name} spending by ${money(drop.previous - drop.current, currency)} compared with last month.` });

  // Concentration
  // Fixed costs (rent, bills) can't be trimmed day to day, so only flag flexible categories.
  const FIXED = ['Housing & Rent', 'Utilities', 'Bills & Subscriptions', 'Education'];
  const top = f.categories[0];
  const topFlexible = f.categories.find((c) => !FIXED.includes(c.name));
  if (topFlexible && topFlexible.sharePercent >= 30 && f.categories.length > 1) {
    out.push({ severity: 'info', title: `${topFlexible.name} is your biggest flexible cost`, message: `${topFlexible.name} is ${topFlexible.sharePercent}% of all expenses this month. Small savings here have the biggest effect.` });
  }

  // Forecast vs overall budget
  if (f.overallBudget && f.forecast.daysElapsed < f.forecast.daysInMonth) {
    if (f.forecast.projected > f.overallBudget.limit) {
      const daysLeft = f.forecast.daysInMonth - f.forecast.daysElapsed;
      const perDay = Math.max(0, (f.overallBudget.limit - f.expense) / daysLeft);
      out.push({ severity: 'warning', title: 'On pace to exceed budget', message: `At your current pace you'll spend about ${money(f.forecast.projected, currency)} vs a ${money(f.overallBudget.limit, currency)} budget. Keep daily spending under ${money(perDay, currency)} to stay on track.` });
    } else {
      out.push({ severity: 'success', title: 'Within budget pace', message: `Projected month-end spending is ${money(f.forecast.projected, currency)}, inside your ${money(f.overallBudget.limit, currency)} budget.` });
    }
  }

  // Exceeded budgets
  const exceeded = f.budgets.filter((b) => b.percent >= 100 && b.name !== 'Overall');
  if (exceeded.length) out.push({ severity: 'danger', title: `${exceeded.length} budget${exceeded.length > 1 ? 's' : ''} exceeded`, message: `Over budget: ${exceeded.map((b) => `${b.name} (${Math.round(b.percent)}%)`).join(', ')}.` });
  if (!f.budgets.length) out.push({ severity: 'info', title: 'Set a budget', message: 'You have no budgets for this month. Setting one enables alerts before you overspend.' });

  // Goals feasibility
  const needed = f.goals.reduce((s, g) => {
    if (!g.deadline) return s;
    const months = Math.max(1, Math.round((new Date(g.deadline).getTime() - Date.now()) / (30.44 * 864e5)));
    return s + g.remaining / months;
  }, 0);
  if (needed > 0) {
    if (f.averageMonthlyNetLast3 < needed) out.push({ severity: 'warning', title: 'Savings goals at risk', message: `Your goals need about ${money(needed, currency)}/month, but you've averaged ${money(f.averageMonthlyNetLast3, currency)}/month net over the last 3 months.` });
    else out.push({ severity: 'success', title: 'Goals are achievable', message: `Your goals need about ${money(needed, currency)}/month and your recent average surplus is ${money(f.averageMonthlyNetLast3, currency)}.` });
  }

  const summary = `In ${monthLabel(f.month)} you earned ${money(f.income, currency)} and spent ${money(f.expense, currency)}${
    top ? `, with ${top.name} the largest category (${top.sharePercent}%)` : ''
  }. Net result: ${f.net >= 0 ? '+' : '−'}${money(Math.abs(f.net), currency)}.`;

  const order = { danger: 0, warning: 1, info: 2, success: 3 };
  return { summary, insights: out.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 8) };
}

/** Step 2b — ask Claude to turn the facts into personalised advice (returns null on any failure). */
async function aiInsights(f: Facts, currency: string): Promise<{ summary: string; insights: Insight[] } | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const system =
    'You are a friendly, practical personal-finance assistant inside a budgeting app. ' +
    'You receive aggregated monthly figures as JSON. Reply ONLY with JSON of the form ' +
    '{"summary": string (2 sentences), "insights": [{"severity": "info"|"warning"|"danger"|"success", "title": string (max 6 words), "message": string (max 40 words)}]} ' +
    'with 3-6 insights. Be specific and use the numbers. Give actionable suggestions. Do not invent data. ' +
    `Amounts are in ${currency}. Do not give investment or legal advice.`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.AI_MODEL, max_tokens: 1000, system, messages: [{ role: 'user', content: JSON.stringify(f) }] }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`AI API ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = body.content.find((c) => c.type === 'text')?.text ?? '';
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const valid = ['info', 'warning', 'danger', 'success'];
    const insights: Insight[] = (json.insights ?? [])
      .filter((i: any) => i && typeof i.title === 'string' && typeof i.message === 'string')
      .map((i: any) => ({ severity: valid.includes(i.severity) ? i.severity : 'info', title: i.title.slice(0, 80), message: i.message.slice(0, 400) }));
    if (!insights.length || typeof json.summary !== 'string') throw new Error('AI returned unexpected format');
    return { summary: json.summary.slice(0, 600), insights };
  } catch (err) {
    console.warn('AI insights failed, falling back to rules:', (err as Error).message);
    return null;
  }
}

// Small in-memory cache so repeated page loads don't re-call the AI. Keyed by the data fingerprint,
// so any change to the user's numbers produces fresh insights.
const cache = new Map<string, { at: number; value: InsightsResult }>();
const TTL = 30 * 60 * 1000;

export async function getInsights(uid: number, month: string, currency: string, refresh = false): Promise<InsightsResult> {
  const facts = await collectFacts(uid, month);
  const key = `${uid}:${month}:${JSON.stringify(facts)}`;
  const hit = cache.get(key);
  if (!refresh && hit && Date.now() - hit.at < TTL) return hit.value;

  const ai = facts.transactionCount > 0 ? await aiInsights(facts, currency) : null;
  const result = ai ?? ruleBasedInsights(facts, currency);
  const value: InsightsResult = { month, source: ai ? 'ai' : 'rules', ...result, facts, generatedAt: new Date().toISOString() };
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
