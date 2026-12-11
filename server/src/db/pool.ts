import pg from 'pg';
import { env } from '../config/env.js';

// Return NUMERIC columns as JS numbers (default is string). Our values are NUMERIC(12,2),
// well inside the safe integer range, so no precision is lost.
pg.types.setTypeParser(1700, (v) => parseFloat(v));
// Return DATE columns as 'YYYY-MM-DD' strings instead of JS Date objects to avoid timezone shifts.
pg.types.setTypeParser(1082, (v) => v);

/** A connection pool reuses DB connections instead of opening one per request. */
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

/** Run a parameterised query. Always pass user input as params ($1, $2...) — never string-concatenate SQL. */
export async function query<T extends pg.QueryResultRow = any>(text: string, params: unknown[] = []) {
  return pool.query<T>(text, params);
}

/** Run several statements atomically: either all succeed or none are applied. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
