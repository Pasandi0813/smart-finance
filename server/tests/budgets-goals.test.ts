import { describe, it, expect } from 'vitest';
import { newUser, categoryId } from './helpers.js';

describe('Budgets and smart alerts', () => {
  it('tracks spending against budgets and fires 80% / 100% alerts once', async () => {
    const { agent } = await newUser();
    const food = await categoryId(agent, 'Food & Dining');
    const b = await agent.post('/api/budgets').send({ month: '2026-06', categoryId: food, amount: 1000 });
    expect(b.status).toBe(201);
    expect(b.body.budget).toMatchObject({ spent: 0, remaining: 1000, status: 'ok' });

    await agent.post('/api/transactions').send({ type: 'expense', amount: 850, categoryId: food, date: '2026-06-03' });
    let list = await agent.get('/api/budgets').query({ month: '2026-06' });
    expect(list.body.budgets[0]).toMatchObject({ spent: 850, percent: 85, status: 'warning' });

    let notes = (await agent.get('/api/notifications')).body.notifications;
    expect(notes.filter((n: any) => n.type === 'budget_warning')).toHaveLength(1);

    await agent.post('/api/transactions').send({ type: 'expense', amount: 10, categoryId: food, date: '2026-06-04' });
    await agent.post('/api/transactions').send({ type: 'expense', amount: 200, categoryId: food, date: '2026-06-05' });
    await agent.post('/api/transactions').send({ type: 'expense', amount: 5, categoryId: food, date: '2026-06-06' });
    notes = (await agent.get('/api/notifications')).body.notifications;
    expect(notes.filter((n: any) => n.type === 'budget_warning')).toHaveLength(1); // not duplicated
    expect(notes.filter((n: any) => n.type === 'budget_exceeded')).toHaveLength(1);

    list = await agent.get('/api/budgets').query({ month: '2026-06' });
    expect(list.body.budgets[0].status).toBe('exceeded');
  });

  it('upserts a budget instead of duplicating it, supports overall budgets and copying', async () => {
    const { agent } = await newUser();
    await agent.post('/api/budgets').send({ month: '2026-06', amount: 500 });
    await agent.post('/api/budgets').send({ month: '2026-06', amount: 700 });
    const list = await agent.get('/api/budgets').query({ month: '2026-06' });
    expect(list.body.budgets).toHaveLength(1);
    expect(list.body.budgets[0]).toMatchObject({ amount: 700, categoryId: null });

    const copy = await agent.post('/api/budgets/copy-previous').send({ month: '2026-07' });
    expect(copy.body.copied).toBe(1);
    expect(copy.body.budgets[0].amount).toBe(700);
  });

  it('rejects budgets on income categories', async () => {
    const { agent } = await newUser();
    const salary = await categoryId(agent, 'Salary');
    expect((await agent.post('/api/budgets').send({ month: '2026-06', categoryId: salary, amount: 10 })).status).toBe(400);
  });

  it('marks notifications as read', async () => {
    const { agent } = await newUser();
    const before = await agent.get('/api/notifications');
    expect(before.body.unreadCount).toBe(1); // welcome message
    await agent.patch('/api/notifications/read-all');
    expect((await agent.get('/api/notifications')).body.unreadCount).toBe(0);
  });
});

describe('Savings goals', () => {
  it('tracks contributions, prevents over-withdrawal and notifies when reached', async () => {
    const { agent } = await newUser();
    const g = await agent.post('/api/goals').send({ name: 'Laptop', targetAmount: 1000, deadline: '2030-01-01' });
    expect(g.status).toBe(201);
    const id = g.body.goal.id;
    expect(g.body.goal).toMatchObject({ percent: 0, remaining: 1000, completed: false });
    expect(g.body.goal.monthlyNeeded).toBeGreaterThan(0);

    let res = await agent.post(`/api/goals/${id}/contributions`).send({ amount: 400 });
    expect(res.body.goal).toMatchObject({ currentAmount: 400, percent: 40 });
    res = await agent.post(`/api/goals/${id}/contributions`).send({ amount: -500 });
    expect(res.status).toBe(400);
    res = await agent.post(`/api/goals/${id}/contributions`).send({ amount: 600, note: 'bonus' });
    expect(res.body.goal).toMatchObject({ completed: true, percent: 100 });

    const contributions = await agent.get(`/api/goals/${id}/contributions`);
    expect(contributions.body.contributions).toHaveLength(2);
    const notes = (await agent.get('/api/notifications')).body.notifications;
    expect(notes.some((n: any) => n.type === 'goal_reached')).toBe(true);
  });

  it("does not allow contributing to someone else's goal", async () => {
    const a = await newUser();
    const b = await newUser();
    const g = await a.agent.post('/api/goals').send({ name: 'Car', targetAmount: 1000 });
    expect((await b.agent.post(`/api/goals/${g.body.goal.id}/contributions`).send({ amount: 10 })).status).toBe(404);
  });
});
