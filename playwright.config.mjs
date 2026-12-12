import {defineConfig} from '@playwright/test';

// Runs against a production build so the test sees what a visitor would get.
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: {timeout: 30_000},
  retries: 0,
  workers: 2,
  outputDir: 'output/e2e-results',
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5191',
    viewport: {width: 1440, height: 900},
    trace: 'retain-on-failure',
    // The disposable Firefox CI profile must exercise WebGL on a GPU-less
    // runner. A separate test forces context creation to fail for fallback.
    ...(process.env.NEUROATLAS_CI_ENGINE === 'firefox' && process.platform === 'linux'
      ? {launchOptions: {firefoxUserPrefs: {'webgl.force-enabled': true}}}
      : {}),
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://127.0.0.1:5191',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
