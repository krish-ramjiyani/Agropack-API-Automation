const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage } = require('../../src/assertions');
const { build, MISSING_ID } = require('../../src/factory');

requireLogin();

// These tests only write to keys they create themselves. Real settings are never changed.
test.describe('System Settings', () => {
  let setting;
  test.beforeAll(async ({ factory }) => { setting = await factory.setting(); });

  test('POST /settings creates a setting', async ({ factory }) => {
    expect(await factory.setting({ value: 'AP' })).toMatchObject({ id: expect.any(Number), value: 'AP' });
  });

  test('POST /settings without a key returns 400', async ({ api }) => {
    expectError(await api.post('/settings', { value: 'x' }), 400);
  });

  test('POST /settings with a used key returns 409', async ({ api }) => {
    expectError(await api.post('/settings', build.setting({ key: setting.key })), 409);
  });

  test('GET /settings returns a page', async ({ api }) => {
    expectPage(await api.get('/settings', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /settings searches by key', async ({ api }) => {
    const rows = expectPage(await api.get('/settings', { search: setting.key }));
    expect(rows.map((row) => row.key)).toEqual([setting.key]);
  });

  test('GET /settings/{id} returns the setting', async ({ api }) => {
    expect(expectSuccess(await api.get(`/settings/${setting.id}`))).toMatchObject({ id: setting.id, key: setting.key });
  });

  test('PUT /settings/{id} updates the value', async ({ api }) => {
    expectSuccess(await api.put(`/settings/${setting.id}`, { value: 'by-id' }));
    expect(expectSuccess(await api.get(`/settings/${setting.id}`)).value).toBe('by-id');
  });

  test('GET /settings/by-key returns the setting', async ({ api }) => {
    expect(expectSuccess(await api.get('/settings/by-key', { key: setting.key }))).toMatchObject({ id: setting.id });
  });

  test('PUT /settings/by-key updates the value', async ({ api }) => {
    expectSuccess(await api.put('/settings/by-key', { value: 'by-key' }, { key: setting.key }));
    expect(expectSuccess(await api.get('/settings/by-key', { key: setting.key })).value).toBe('by-key');
  });

  test('an update with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/settings/${setting.id}`, {}), 400);
    expectError(await api.put('/settings/by-key', {}, { key: setting.key }), 400);
  });

  test('by-key without the key parameter returns 400', async ({ api }) => {
    expectError(await api.get('/settings/by-key'), 400);
    expectError(await api.put('/settings/by-key', { value: 'x' }), 400);
    expectError(await api.delete('/settings/by-key'), 400);
  });

  test('POST /settings/bulk creates and updates in one call', async ({ api, factory }) => {
    const existing = await factory.setting();
    const fresh = build.setting({ value: 'bulk' });
    const result = expectSuccess(await api.post('/settings/bulk', {
      settings: [{ key: existing.key, value: 'bulk' }, fresh],
    }));
    try {
      expect(result).toEqual(expect.arrayContaining([
        expect.objectContaining({ key: existing.key, action: 'updated' }),
        expect.objectContaining({ key: fresh.key, action: 'created' }),
      ]));
      for (const key of [existing.key, fresh.key]) {
        expect(expectSuccess(await api.get('/settings/by-key', { key })).value).toBe('bulk');
      }
    } finally {
      await api.delete('/settings/by-key', { key: fresh.key });
    }
  });

  test('POST /settings/bulk with an empty array returns 400', async ({ api }) => {
    expectError(await api.post('/settings/bulk', { settings: [] }), 400);
  });

  test('DELETE /settings/{id} removes the setting', async ({ api, factory }) => {
    const target = await factory.setting();
    expectSuccess(await api.delete(`/settings/${target.id}`));
    expectError(await api.get(`/settings/${target.id}`), 404);
  });

  test('DELETE /settings/by-key removes the setting', async ({ api, factory }) => {
    const target = await factory.setting();
    expect(expectSuccess(await api.delete('/settings/by-key', { key: target.key }))).toMatchObject({ key: target.key });
    expectError(await api.get('/settings/by-key', { key: target.key }), 404);
  });

  test('an unknown id or key returns 404', async ({ api }) => {
    const { key } = build.setting();
    expectError(await api.get(`/settings/${MISSING_ID}`), 404);
    expectError(await api.put(`/settings/${MISSING_ID}`, { value: 'x' }), 404);
    expectError(await api.delete(`/settings/${MISSING_ID}`), 404);
    expectError(await api.put('/settings/by-key', { value: 'x' }, { key }), 404);
    expectError(await api.delete('/settings/by-key', { key }), 404);
  });
});
