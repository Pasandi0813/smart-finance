import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Tests share one database, so run files one after another.
    fileParallelism: false,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 20000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:5432/finance_test',
      JWT_SECRET: 'test-secret-that-is-definitely-longer-than-32-chars',
      ANTHROPIC_API_KEY: '',
    },
  },
});
