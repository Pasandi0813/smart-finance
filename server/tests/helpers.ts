import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

let counter = 0;
/** Registers a fresh user and returns a supertest agent that keeps the auth cookie. */
export async function newUser(name = 'Test User') {
  const agent = request.agent(app);
  const email = `user${Date.now()}${counter++}@example.com`;
  const res = await agent.post('/api/auth/register').send({ name, email, password: 'Passw0rd!' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, email, user: res.body.user };
}

export async function categoryId(agent: ReturnType<typeof request.agent>, name: string) {
  const res = await agent.get('/api/categories');
  return res.body.categories.find((c: any) => c.name === name).id as number;
}
