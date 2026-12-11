import { describe, it, expect } from 'vitest';
import { newUser, categoryId } from './helpers.js';
import { ruleBasedInsights } from '../src/services/insights.js';
import { monthRange, shiftMonth, daysInMonth } from '../src/utils/dates.js';

describe('Date utilities', () => {
  it('handles month boundaries and leap years', () => {
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2027-01-01' });
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 14)).toBe('2028-01');
    expect(daysInMonth('2028-02')).toBe(29);
  });
});

describe('Analytics, insights and reports', () => {
  async function seeded() {
    const u = await newUser();
    const food = await categoryId(u.agent, 'Food & Dining');
    const shop = await categoryId(u.agent, 'Shopping');
    const salary = await categoryId(u.agent, 'Salary');
    const add = (type: string, amount: number, categoryId: number, date: string) =>
      u.agent.post('/api/transactions').send({ type, amount, categoryId, date });
    await add('income', 100000, salary, '2025-01-01');
    await add('expense', 20000, food, '2025-01-05');
    await add('expense', 10000, shop, '2025-01-09');
    await add('income', 100000, salary, '2025-02-01');
    await add('expense', 22000, food, '2025-02-05');
    await add('expense', 40000, shop, '2025-02-09');
    return u;
  }

  it('computes monthly summary and month-over-month change', async () => {
    const { agent } = await seeded();
    const s = (await agent.get('/api/analytics/summary').query({ month: '2025-02' })).body;
    expect(s).toMatchObject({ income: 100000, expense: 62000, net: 38000, savingsRate: 38 });
    expect(s.change.expense).toBe(106.7);
  });

  it('returns a zero-filled trend and category breakdown', async () => {
    const { agent } = await seeded();
    const trend = (await agent.get('/api/analytics/trend').query({ month: '2025-03', months: 4 })).body.trend;
    expect(trend.map((t: any) => t.month)).toEqual(['2024-12', '2025-01', '2025-02', '2025-03']);
    expect(trend[0].expense).toBe(0);
    const cats = (await agent.get('/api/analytics/categories').query({ month: '2025-02' })).body.categories;
    expect(cats[0]).toMatchObject({ name: 'Shopping', total: 40000, percent: 64.5 });
  });

  it('builds the dashboard in one request', async () => {
    const { agent } = await seeded();
    const d = (await agent.get('/api/analytics/dashboard').query({ month: '2025-02' })).body;
    expect(d.daily).toHaveLength(28);
    expect(d.daily[27].cumulative).toBe(62000);
    expect(d.recentTransactions.length).toBeGreaterThan(0);
  });

  it('generates rule-based insights that spot the spending jump', async () => {
    const { agent } = await seeded();
    const res = (await agent.get('/api/analytics/insights').query({ month: '2025-02' })).body;
    expect(res.source).toBe('rules');
    expect(res.insights.some((i: any) => i.title.startsWith('Shopping up 300%'))).toBe(true);
    expect(res.summary).toContain('February 2025');
  });

  it('flags overspending in the rule engine', () => {
    const r = ruleBasedInsights(
      {
        month: '2025-02', income: 1000, expense: 1500, net: -500, savingsRate: -50, previousMonth: { income: 0, expense: 0, net: 0 },
        transactionCount: 3, forecast: { daysElapsed: 28, daysInMonth: 28, projected: 1500, method: 'actual' },
        categories: [], budgets: [], overallBudget: null, averageMonthlyNetLast3: 0, goals: [],
      },
      'LKR',
    );
    expect(r.insights[0]).toMatchObject({ severity: 'danger', title: 'Spending more than you earn' });
  });

  it('produces a JSON report and a real PDF', async () => {
    const { agent } = await seeded();
    const json = await agent.get('/api/reports/monthly').query({ month: '2025-02' });
    expect(json.body.report.summary.expense).toBe(62000);
    expect(json.body.report.topExpenses[0].amount).toBe(40000);
    const pdf = await agent.get('/api/reports/monthly/pdf').query({ month: '2025-02' }).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });
});
