import { defineConfig } from '@playwright/test';

// E2E runs against `wrangler dev` (the real Worker, D1 and built assets),
// or against a deployed URL with E2E_BASE_URL=https://...
const external = process.env.E2E_BASE_URL;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: external ?? 'http://localhost:8788', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
  webServer: external
    ? undefined
    : {
        command: 'npx vite build && npx wrangler d1 migrations apply countersign --local --persist-to .wrangler/e2e && npx wrangler dev --port 8788 --persist-to .wrangler/e2e',
        url: 'http://localhost:8788/api/me',
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
