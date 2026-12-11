import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app, newUser } from './helpers.js';

describe('Authentication', () => {
  it('registers, sets an httpOnly cookie and seeds default categories', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({ name: 'Maneesha', email: 'M@Example.com', password: 'Secret123' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Maneesha', email: 'm@example.com', currency: 'LKR' });
    expect(res.body.user.password_hash).toBeUndefined();
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/sf_token=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    const cats = await agent.get('/api/categories');
    expect(cats.body.categories.length).toBe(15);
  });

  it('rejects duplicate emails', async () => {
    const { email } = await newUser();
    const res = await request(app).post('/api/auth/register').send({ name: 'X Y', email, password: 'Secret123' });
    expect(res.status).toBe(409);
  });

  it('validates input with field-level errors', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('logs in with correct credentials and rejects wrong ones with a generic message', async () => {
    const { email } = await newUser();
    const ok = await request(app).post('/api/auth/login').send({ email, password: 'Passw0rd!' });
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrong-pass1' });
    expect(bad.status).toBe(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong-pass1' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error).toBe(bad.body.error);
  });

  it('protects private routes', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/transactions')).status).toBe(401);
    const forged = await request(app).get('/api/auth/me').set('Cookie', 'sf_token=abc.def.ghi');
    expect(forged.status).toBe(401);
  });

  it('session endpoint returns null quietly when logged out', async () => {
    const anon = await request(app).get('/api/auth/session');
    expect(anon.status).toBe(200);
    expect(anon.body.user).toBeNull();
    const { agent } = await newUser('Sess User');
    expect((await agent.get('/api/auth/session')).body.user.name).toBe('Sess User');
  });

  it('logout clears the session', async () => {
    const { agent } = await newUser();
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('changing password invalidates sessions on other devices', async () => {
    const { agent, email } = await newUser();
    const other = request.agent(app);
    await other.post('/api/auth/login').send({ email, password: 'Passw0rd!' });
    expect((await other.get('/api/auth/me')).status).toBe(200);

    const res = await agent.post('/api/auth/change-password').send({ currentPassword: 'Passw0rd!', newPassword: 'NewPass123' });
    expect(res.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(200); // this device gets a fresh cookie
    expect((await other.get('/api/auth/me')).status).toBe(401); // the other device is logged out
  });

  it('updates profile', async () => {
    const { agent } = await newUser();
    const res = await agent.patch('/api/auth/me').send({ name: 'New Name', currency: 'usd' });
    expect(res.body.user).toMatchObject({ name: 'New Name', currency: 'USD' });
  });
});
