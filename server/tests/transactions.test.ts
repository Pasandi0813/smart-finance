import { describe, it, expect } from 'vitest';
import { newUser, categoryId } from './helpers.js';

describe('Transactions', () => {
  it('creates, reads, updates and deletes a transaction', async () => {
    const { agent } = await newUser();
    const food = await categoryId(agent, 'Food & Dining');
    const created = await agent.post('/api/transactions').send({ type: 'expense', amount: '1250.555', categoryId: food, description: 'Lunch', date: '2026-03-05' });
    expect(created.status).toBe(201);
    expect(created.body.transaction).toMatchObject({ amount: 1250.56, categoryName: 'Food & Dining', date: '2026-03-05' });
    const id = created.body.transaction.id;

    const updated = await agent.put(`/api/transactions/${id}`).send({ type: 'expense', amount: 900, categoryId: food, description: 'Dinner', date: '2026-03-06' });
    expect(updated.body.transaction).toMatchObject({ amount: 900, description: 'Dinner' });

    expect((await agent.delete(`/api/transactions/${id}`)).status).toBe(204);
    expect((await agent.get(`/api/transactions/${id}`)).status).toBe(404);
  });

  it('rejects invalid amounts, dates and mismatched category types', async () => {
    const { agent } = await newUser();
    const salary = await categoryId(agent, 'Salary');
    expect((await agent.post('/api/transactions').send({ type: 'expense', amount: -5, date: '2026-03-01' })).status).toBe(400);
    expect((await agent.post('/api/transactions').send({ type: 'expense', amount: 5, date: '2026-13-01' })).status).toBe(400);
    const mismatch = await agent.post('/api/transactions').send({ type: 'expense', amount: 5, categoryId: salary, date: '2026-03-01' });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.details.categoryId).toBeDefined();
  });

  it("never exposes or modifies another user's data", async () => {
    const a = await newUser('Alice');
    const b = await newUser('Bob');
    const tx = await a.agent.post('/api/transactions').send({ type: 'income', amount: 100, date: '2026-03-01' });
    const id = tx.body.transaction.id;
    expect((await b.agent.get(`/api/transactions/${id}`)).status).toBe(404);
    expect((await b.agent.put(`/api/transactions/${id}`).send({ type: 'income', amount: 1, date: '2026-03-01' })).status).toBe(404);
    expect((await b.agent.delete(`/api/transactions/${id}`)).status).toBe(404);
    expect((await b.agent.get('/api/transactions')).body.transactions).toHaveLength(0);
    const aliceCat = await categoryId(a.agent, 'Transport');
    expect((await b.agent.post('/api/transactions').send({ type: 'expense', amount: 1, categoryId: aliceCat, date: '2026-03-01' })).status).toBe(400);
  });

  it('filters, searches, sorts, paginates and totals', async () => {
    const { agent } = await newUser();
    const food = await categoryId(agent, 'Food & Dining');
    const rows = [
      { type: 'income', amount: 1000, description: 'Salary', date: '2026-04-01' },
      { type: 'expense', amount: 50, description: 'Coffee beans', date: '2026-04-02', categoryId: food },
      { type: 'expense', amount: 200, description: 'Groceries', date: '2026-04-10', categoryId: food },
      { type: 'expense', amount: 75, description: '100% juice', date: '2026-05-01' },
    ];
    for (const r of rows) await agent.post('/api/transactions').send(r);

    const april = await agent.get('/api/transactions').query({ from: '2026-04-01', to: '2026-04-30' });
    expect(april.body.pagination.total).toBe(3);
    expect(april.body.totals).toEqual({ income: 1000, expense: 250 });

    const search = await agent.get('/api/transactions').query({ search: 'coffee' });
    expect(search.body.transactions.map((t: any) => t.description)).toEqual(['Coffee beans']);
    // % is treated literally, not as a wildcard
    expect((await agent.get('/api/transactions').query({ search: '100%' })).body.transactions).toHaveLength(1);

    const sorted = await agent.get('/api/transactions').query({ type: 'expense', sort: 'amount_desc' });
    expect(sorted.body.transactions.map((t: any) => t.amount)).toEqual([200, 75, 50]);

    const page2 = await agent.get('/api/transactions').query({ pageSize: 3, page: 2 });
    expect(page2.body.transactions).toHaveLength(1);
    expect(page2.body.pagination.totalPages).toBe(2);

    expect((await agent.get('/api/transactions').query({ sort: 'amount; DROP TABLE users' })).status).toBe(400);
  });

  it('exports CSV with formula injection neutralised', async () => {
    const { agent } = await newUser();
    await agent.post('/api/transactions').send({ type: 'expense', amount: 10, description: '=HYPERLINK("http://evil")', date: '2026-04-01' });
    const res = await agent.get('/api/transactions/export');
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });

  it('keeps transactions when their category is deleted', async () => {
    const { agent } = await newUser();
    const created = await agent.post('/api/categories').send({ name: 'Pets', type: 'expense', color: '#123456' });
    const tx = await agent.post('/api/transactions').send({ type: 'expense', amount: 10, categoryId: created.body.category.id, date: '2026-04-01' });
    await agent.delete(`/api/categories/${created.body.category.id}`);
    const after = await agent.get(`/api/transactions/${tx.body.transaction.id}`);
    expect(after.body.transaction.categoryId).toBeNull();
  });
});
