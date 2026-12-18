import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

/**
 * End-to-end tests against the real API on a seeded in-memory database (never a real one).
 * The API comes from the backend checkout: KITCHEN_E2E_BE_DIR, default ../fud-farmer-crm-be.
 * Its e2e server seeds Ikeja's kitchen history and runs the history move before it listens.
 */
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3456);
const API_PORT = Number(process.env.E2E_API_PORT ?? 4010);
export const WEB_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://localhost:${API_PORT}/`;
/** E2E_REUSE=1 uses servers you already started (both must be the e2e ones). */
const reuse = process.env.E2E_REUSE === '1';
const backendDir = path.resolve(__dirname, process.env.KITCHEN_E2E_BE_DIR ?? '../fud-farmer-crm-be');

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // The journeys share one seeded database and change it, so they run in order.
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 900 },
  },
  webServer: [
    {
      command: 'npm run e2e:server',
      cwd: backendDir,
      port: API_PORT,
      timeout: 300_000,
      reuseExistingServer: reuse,
      stdout: 'pipe',
      env: { E2E_API_PORT: String(API_PORT), E2E_WEB_ORIGIN: WEB_URL },
    },
    {
      command: `npx next dev --webpack -p ${WEB_PORT}`,
      url: `${WEB_URL}/login`,
      timeout: 300_000,
      // A dev server already on this port may point at another API, so start a fresh one unless told.
      reuseExistingServer: reuse,
      env: { NEXT_PUBLIC_API_URL: API_URL },
    },
  ],
});
