import { beforeAll, afterAll } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';

beforeAll(async () => {
  await migrate(false);
  // Clean slate for each test file (cascades to all user-owned tables).
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await pool.end();
});
