const { defineConfig } = require('@playwright/test');
const { baseURL } = require('./src/config');

module.exports = defineConfig({
  testDir: './tests',
  globalSetup: require.resolve('./src/globalSetup'),
  // The tests share one database, so they run one at a time. Retries are off
  // because repeating a write can hide a real failure.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: { baseURL },
  projects: [
    { name: 'public', testDir: './tests/public' },
    { name: 'setup', testMatch: /auth\.setup\.js/ },
    { name: 'authenticated', testDir: './tests/authenticated', dependencies: ['setup'] },
  ],
});
