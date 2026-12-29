const fs = require('fs');
const path = require('path');
const { test, expect, requireLogin } = require('../src/fixtures');
const { expectSuccess } = require('../src/assertions');
const { adminEmail, adminPassword, sessionFile } = require('../src/config');

requireLogin();

test('log in as superadmin', async ({ anon }) => {
  const data = expectSuccess(await anon.post('/users/login', { email: adminEmail, password: adminPassword }));
  expect(data.accessToken).toEqual(expect.any(String));
  expect(data.user.role, 'the tests need a superadmin account').toBe('superadmin');

  fs.mkdirSync(path.dirname(sessionFile), { recursive: true });
  fs.writeFileSync(sessionFile, JSON.stringify({ token: data.accessToken }));
});
