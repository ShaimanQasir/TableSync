import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests run against the real stack: the production build of this app on :3000 and the backend on :3001
 * (start it with `npm run infra:up && npm run start` in backend/, with the demo data seeded).
 * Set E2E_BASE_URL to test an already running deployment instead (for example the Docker stack: `E2E_BASE_URL=http://localhost`).
 * To test beside running dev servers, serve a build on other ports and set both E2E_BASE_URL and E2E_API_URL.
 * The installed Chrome is used, so no browser download is needed.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'npm run start', url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
