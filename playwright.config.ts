import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the production build (API + SPA on one port) and a
 * freshly seeded database. Set E2E_BASE_URL to test an already-running server
 * instead of starting one.
 */
const externalBaseUrl = process.env.E2E_BASE_URL;
const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false, // tests share the seeded demo data
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: externalBaseUrl ?? `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: 'node apps/api/dist/server.js',
        url: `http://localhost:${port}/healthz`,
        reuseExistingServer: !process.env.CI,
        env: {
          PORT: String(port),
          WEB_DIST_DIR: 'apps/web/dist',
          NODE_ENV: 'development',
          LOG_LEVEL: 'warn',
          // The suite makes many code attempts from one IP; production keeps the default (10).
          INVITE_VERIFY_LIMIT: '1000',
          DATABASE_URL:
            process.env.DATABASE_URL ?? 'postgresql://wedding:wedding@localhost:5432/wedding',
          AUTH_SECRET: process.env.AUTH_SECRET ?? 'e2e-secret-that-is-at-least-32-characters',
        },
      },
});
