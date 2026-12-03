import {defineConfig} from '@playwright/test';

// Runs against a production build so the test sees what a visitor would get.
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: {timeout: 30_000},
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  outputDir: 'output/e2e-results',
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5191',
    viewport: {width: 1440, height: 900},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://127.0.0.1:5191',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
