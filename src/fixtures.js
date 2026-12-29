const fs = require('fs');
const base = require('@playwright/test');
const { ApiClient } = require('./apiClient');
const { Factory } = require('./factory');
const { hasCredentials, sessionFile } = require('./config');

/**
 * anon    - client without a token
 * api     - client logged in as superadmin
 * factory - creates test records and deletes them when the worker finishes
 */
const test = base.test.extend({
  anon: [async ({}, use) => {
    const client = await ApiClient.create();
    await use(client);
    await client.dispose();
  }, { scope: 'worker' }],

  api: [async ({}, use) => {
    const { token } = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    const client = await ApiClient.create(token);
    await use(client);
    await client.dispose();
  }, { scope: 'worker' }],

  factory: [async ({ api }, use) => {
    const factory = new Factory(api);
    await use(factory);
    await factory.cleanup();
  }, { scope: 'worker', timeout: 180_000 }],
});

/** Call at the top of a spec file that needs a login. */
function requireLogin() {
  test.skip(!hasCredentials, 'Set ADMIN_EMAIL and ADMIN_PASSWORD in .env to run this test');
}

module.exports = { test, expect: base.expect, requireLogin };
