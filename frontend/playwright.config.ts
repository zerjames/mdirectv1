import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  snapshotPathTemplate: '{testDir}/../test-results/visual-baselines/{testFilePath}/{arg}{ext}',
  globalSetup: './tests/setup.cjs',
  use: {
    baseURL: `http://127.0.0.1:${process.env.E2E_FRONTEND_PORT || 33100}`,
    channel: process.env.E2E_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    // Keep native control text rendering consistent between reference and current screenshots.
    launchOptions: { args: ['--disable-lcd-text'] },
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Asia/Jakarta',
    locale: 'id-ID',
    geolocation: { latitude: -6.2, longitude: 106.816666 },
    permissions: ['geolocation'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
