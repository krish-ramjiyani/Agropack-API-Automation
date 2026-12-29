const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, uid, MISSING_ID, STRONG_PASSWORD } = require('../../src/factory');
const { ApiClient } = require('../../src/apiClient');
const { adminEmail } = require('../../src/config');

requireLogin();

const NEW_PASSWORD = 'QaChanged@6789';
const login = (anon, email, password) => anon.post('/users/login', { email, password });

/** Runs a callback with a client that is logged in as the given test user. */
async function asUser(anon, user, callback) {
  const { accessToken } = expectSuccess(await login(anon, user.email, user.password));
  const client = await ApiClient.create(accessToken);
  try {
    return await callback(client);
  } finally {
    await client.dispose();
  }
}

test.describe('Users: management', () => {
  let user;
  test.beforeAll(async ({ factory }) => { user = await factory.user(); });

  for (const role of ['qc_head', 'site_manager', 'site_supervisor', 'lab_chemist']) {
    test(`POST /users creates a ${role}`, async ({ factory }) => {
      const created = await factory.user({ role });
      expect(created).toMatchObject({ id: expect.any(Number), role, status: 'active' });
    });
  }

  test('POST /users does not return the password or its hash', async ({ api }) => {
    const body = build.user();
    const res = await api.post('/users', body);
    const { id } = expectSuccess(res, 201);
    await api.delete(`/users/${id}`);
    expect(res.text).not.toContain(body.password);
    expect(res.text).not.toMatch(/\$2[aby]\$/);
  });

  test('POST /users with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/users', {}), 400);
    expectError(await api.post('/users', build.user({ email: 'not-an-email' })), 400);
    expectError(await api.post('/users', build.user({ phone_number: '123' })), 400);
    expectError(await api.post('/users', build.user({ password: '123' })), 400);
  });

  test('POST /users with a used email returns 409', async ({ api }) => {
    expectError(await api.post('/users', build.user({ email: user.email })), 409);
  });

  test('GET /users returns a page', async ({ api }) => {
    expectPage(await api.get('/users', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /users searches and filters by role', async ({ api }) => {
    const rows = expectPage(await api.get('/users', { search: user.email, role: 'lab_chemist' }));
    expectFiltered(rows, user.id, (row) => row.role === 'lab_chemist');
  });

  test('GET /users/{id} returns the user', async ({ api }) => {
    expect(expectSuccess(await api.get(`/users/${user.id}`))).toMatchObject({ id: user.id, email: user.email });
  });

  test('PUT /users/{id} updates the user', async ({ api }) => {
    const name = `QA Renamed ${uid()}`;
    expectSuccess(await api.put(`/users/${user.id}`, { name }));
    expect(expectSuccess(await api.get(`/users/${user.id}`)).name).toBe(name);
  });

  test('PUT /users/{id} with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/users/${user.id}`, {}), 400);
  });

  test('PUT /users/{id} with a used email returns 409', async ({ api, factory }) => {
    const other = await factory.user();
    expectError(await api.put(`/users/${other.id}`, { email: user.email }), 409);
  });

  test('PUT /users/{id}/status blocks the login of an inactive user', async ({ api, anon, factory }) => {
    const target = await factory.user();
    expect(expectSuccess(await api.put(`/users/${target.id}/status`, { status: 'inactive' })).status).toBe('inactive');
    expectError(await login(anon, target.email, target.password), 403);
    expectSuccess(await api.put(`/users/${target.id}/status`, { status: 'active' }));
    expectSuccess(await login(anon, target.email, target.password));
  });

  test('PUT /users/{id}/status with an invalid status returns 400', async ({ api }) => {
    expectError(await api.put(`/users/${user.id}/status`, { status: 'unknown' }), 400);
  });

  test('DELETE /users/{id} deletes the user and stops the login', async ({ api, anon, factory }) => {
    const target = await factory.user();
    expect(expectSuccess(await api.delete(`/users/${target.id}`))).toMatchObject({ id: target.id, is_deleted: true });
    expectError(await api.get(`/users/${target.id}`), 404);
    expect((await login(anon, target.email, target.password)).body.success).toBe(false);
  });

  test('an unknown id returns 404', async ({ api }) => {
    expectError(await api.get(`/users/${MISSING_ID}`), 404);
    expectError(await api.put(`/users/${MISSING_ID}`, { name: 'x' }), 404);
    expectError(await api.put(`/users/${MISSING_ID}/status`, { status: 'active' }), 404);
    expectError(await api.delete(`/users/${MISSING_ID}`), 404);
  });
});

test.describe('Users: own account', () => {
  test('POST /users/login with a wrong password returns 400', async ({ anon, factory }) => {
    const user = await factory.user();
    expectError(await login(anon, user.email, 'Wrong@12345'), 400);
  });

  test('GET /users/check-email finds a registered email', async ({ anon }) => {
    expect(expectSuccess(await anon.get('/users/check-email', { email: adminEmail })).exists).toBe(true);
  });

  test('GET /users/me returns the logged-in user', async ({ api }) => {
    const me = expectSuccess(await api.get('/users/me'));
    expect(me.email.toLowerCase()).toBe(adminEmail.toLowerCase());
    expect(me).not.toHaveProperty('password');
  });

  test('PUT /users/profile updates the own profile', async ({ anon, factory }) => {
    const user = await factory.user();
    await asUser(anon, user, async (self) => {
      expectSuccess(await self.put('/users/profile', { name: 'QA Self Update', phone_number: '9123456780' }));
      expect(expectSuccess(await self.get('/users/me'))).toMatchObject({ name: 'QA Self Update', phone_number: '9123456780' });
      expectError(await self.put('/users/profile', { phone_number: '123' }), 400);
    });
  });

  test('PUT /users/change-password replaces the password', async ({ anon, factory }) => {
    const user = await factory.user();
    await asUser(anon, user, async (self) => {
      const path = '/users/change-password';
      expectError(await self.put(path, { currentPassword: 'Wrong@12345', newPassword: NEW_PASSWORD }), 400);
      expectError(await self.put(path, { currentPassword: user.password, newPassword: user.password }), 400);
      expectSuccess(await self.put(path, { currentPassword: user.password, newPassword: NEW_PASSWORD }));
    });
    expectError(await login(anon, user.email, user.password), 400);
    expectSuccess(await login(anon, user.email, NEW_PASSWORD));
  });
});

test.describe('Admin: POST /admin/reset-password', () => {
  test('sets a new password for the user', async ({ api, anon, factory }) => {
    const user = await factory.user();
    const data = expectSuccess(await api.post('/admin/reset-password', { email: user.email, password: NEW_PASSWORD }));
    expect(data).toMatchObject({ email: user.email });
    expectSuccess(await login(anon, user.email, NEW_PASSWORD));
  });

  test('invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/admin/reset-password', { email: 'not-an-email', password: STRONG_PASSWORD }), 400);
    expectError(await api.post('/admin/reset-password', { email: 'qa@example.com', password: '123' }), 400);
  });

  test('an unknown email returns 404', async ({ api }) => {
    expectError(await api.post('/admin/reset-password', { email: build.user().email, password: STRONG_PASSWORD }), 404);
  });

  test('an inactive user returns 403', async ({ api, factory }) => {
    const user = await factory.user({ status: 'inactive' });
    expectError(await api.post('/admin/reset-password', { email: user.email, password: NEW_PASSWORD }), 403);
  });
});
