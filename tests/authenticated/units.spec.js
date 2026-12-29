const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, MISSING_ID } = require('../../src/factory');

requireLogin();

test.describe('Units', () => {
  let unit;
  test.beforeAll(async ({ factory }) => { unit = await factory.unit(); });

  test('POST /units creates a unit', async ({ factory }) => {
    const created = await factory.unit({ plant_name: 'QA Plant' });
    expect(created).toMatchObject({ id: expect.any(Number), plant_name: 'QA Plant', status: 'active' });
  });

  test('POST /units without required fields returns 400', async ({ api }) => {
    expectError(await api.post('/units', {}), 400);
  });

  test('POST /units with a non-numeric pincode returns 400', async ({ api }) => {
    expectError(await api.post('/units', build.unit({ pincode: 'ABCDE' })), 400);
  });

  test('POST /units with a used unit_code returns 409', async ({ api }) => {
    expectError(await api.post('/units', build.unit({ unit_code: unit.unit_code })), 409);
  });

  test('GET /units returns a page', async ({ api }) => {
    expectPage(await api.get('/units', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /units searches and filters', async ({ api }) => {
    const rows = expectPage(await api.get('/units', { search: unit.unit_code, status: 'active' }));
    expectFiltered(rows, unit.id, (row) => row.status === 'active');
  });

  test('GET /units/{id} returns the unit', async ({ api }) => {
    expect(expectSuccess(await api.get(`/units/${unit.id}`))).toMatchObject({ id: unit.id, unit_code: unit.unit_code });
  });

  test('PUT /units/{id} updates the unit', async ({ api }) => {
    expectSuccess(await api.put(`/units/${unit.id}`, { city: 'Ahmedabad' }));
    expect(expectSuccess(await api.get(`/units/${unit.id}`)).city).toBe('Ahmedabad');
  });

  test('PUT /units/{id} with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/units/${unit.id}`, {}), 400);
  });

  test('PUT /units/{id} with a used unit_code returns 409', async ({ api, factory }) => {
    const other = await factory.unit();
    expectError(await api.put(`/units/${other.id}`, { unit_code: unit.unit_code }), 409);
  });

  test('DELETE /units/{id} hides the unit and reserves its code', async ({ api, factory }) => {
    const target = await factory.unit();
    expectSuccess(await api.delete(`/units/${target.id}`));
    expectError(await api.get(`/units/${target.id}`), 404);
    expectError(await api.post('/units', build.unit({ unit_code: target.unit_code })), 409);
  });

  test('an unknown id returns 404', async ({ api }) => {
    expectError(await api.get(`/units/${MISSING_ID}`), 404);
    expectError(await api.put(`/units/${MISSING_ID}`, { city: 'Surat' }), 404);
    expectError(await api.delete(`/units/${MISSING_ID}`), 404);
  });
});
