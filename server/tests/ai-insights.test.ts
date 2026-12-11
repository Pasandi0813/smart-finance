import { describe, it, expect, vi, afterEach } from 'vitest';
import { newUser, categoryId } from './helpers.js';
import { env } from '../src/config/env.js';
import { getInsights } from '../src/services/insights.js';

async function userWithData() {
  const u = await newUser();
  const food = await categoryId(u.agent, 'Food & Dining');
  await u.agent.post('/api/transactions').send({ type: 'income', amount: 50000, date: '2025-03-01' });
  await u.agent.post('/api/transactions').send({ type: 'expense', amount: 12000, categoryId: food, description: 'Secret shop name', date: '2025-03-04' });
  return u.user.id as number;
}

describe('AI insights (Claude API)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    env.ANTHROPIC_API_KEY = '';
  });

  it('uses the AI response when available and never sends transaction descriptions', async () => {
    const uid = await userWithData();
    env.ANTHROPIC_API_KEY = 'test-key';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        content: [{ type: 'text', text: '{"summary":"You saved well.","insights":[{"severity":"success","title":"Great month","message":"You kept 76% of income."},{"severity":"bogus","title":"Food","message":"Watch food."}]}' }],
      })),
    );
    vi.stubGlobal('fetch', fetchMock);

    const r = await getInsights(uid, '2025-03', 'LKR', true);
    expect(r.source).toBe('ai');
    expect(r.summary).toBe('You saved well.');
    expect(r.insights[1].severity).toBe('info'); // invalid severity sanitised
    const body = fetchMock.mock.calls[0][1].body as string;
    expect(body).not.toContain('Secret shop name');
    expect(fetchMock.mock.calls[0][1].headers['x-api-key']).toBe('test-key');
  });

  it('falls back to the rule engine when the AI call fails', async () => {
    const uid = await userWithData();
    env.ANTHROPIC_API_KEY = 'test-key';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('overloaded', { status: 529 })));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await getInsights(uid, '2025-03', 'LKR', true);
    expect(r.source).toBe('rules');
    expect(r.insights.length).toBeGreaterThan(0);
  });
});
