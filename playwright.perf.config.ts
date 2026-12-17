import { defineConfig } from '@playwright/test';

// Performance scenarios (npm run perf): 1, 5, 10, 20 and 50 tabs, and the assistant with split
// view. They measure this machine only; see docs/PERFORMANCE.md for how to read the numbers.
export default defineConfig({
  testDir: './tests/perf',
  timeout: 20 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: [['list']],
});
