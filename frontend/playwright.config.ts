import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke tests against the production build (ST-08). `npm run test:e2e` builds
 * nothing itself: run `npm run build` first, then this serves dist/ with
 * `vite preview` and opens it in Chromium. Set E2E_BASE_URL to test a deployed
 * site instead, such as a Vercel preview; no local server starts then.
 */
const deployed = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: deployed ?? 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: deployed
    ? undefined
    : {
        command: 'npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
      },
});
