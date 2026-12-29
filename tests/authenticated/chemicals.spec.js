const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, NIL_UUID } = require('../../src/factory');

requireLogin();

test.describe('Chemicals', () => {
  let chemical;
  test.beforeAll(async ({ factory }) => { chemical = await factory.chemical(); });

  test('POST /chemicals creates a chemical', async ({ factory }) => {
    const created = await factory.chemical({ qty: 250.5 });
    expect(created).toMatchObject({ id: expect.stringMatching(/^[0-9a-f-]{36}$/i), status: 'in_stock' });
    expect(Number(created.qty)).toBe(250.5);
  });

  test('POST /chemicals with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/chemicals', {}), 400);
    expectError(await api.post('/chemicals', build.chemical({ qty: -1 })), 400);
    expectError(await api.post('/chemicals', build.chemical({ usage_type: 'unknown' })), 400);
  });

  test('POST /chemicals with a used name returns 409', async ({ api }) => {
    expectError(await api.post('/chemicals', build.chemical({ name: chemical.name })), 409);
  });

  test('GET /chemicals returns a page with reorderCount', async ({ api }) => {
    const res = await api.get('/chemicals', { page: 1, limit: 5 });
    expectPage(res, { limit: 5 });
    expect(Number(res.body.data.reorderCount)).toBeGreaterThanOrEqual(0);
  });

  test('GET /chemicals searches and filters', async ({ api }) => {
    const rows = expectPage(await api.get('/chemicals', { search: chemical.name, usage_type: 'both' }));
    expectFiltered(rows, chemical.id, (row) => row.usage_type === 'both');
  });

  test('GET /chemicals/reorder-alerts lists only low or empty stock', async ({ api, factory }) => {
    const low = await factory.chemical({ qty: 1, status: 'low_stock' });
    const { count, chemicals } = expectSuccess(await api.get('/chemicals/reorder-alerts'));
    expect(count).toBe(chemicals.length);
    expectFiltered(chemicals, low.id, (row) => ['low_stock', 'out_of_stock'].includes(row.status));
  });

  test('GET /chemicals/{id} returns the chemical', async ({ api }) => {
    expect(expectSuccess(await api.get(`/chemicals/${chemical.id}`))).toMatchObject({ id: chemical.id, name: chemical.name });
  });

  test('PUT /chemicals/{id} updates the chemical', async ({ api }) => {
    expectSuccess(await api.put(`/chemicals/${chemical.id}`, { formula: 'KCl' }));
    expect(expectSuccess(await api.get(`/chemicals/${chemical.id}`)).formula).toBe('KCl');
  });

  test('PUT /chemicals/{id} with a negative qty returns 400', async ({ api }) => {
    expectError(await api.put(`/chemicals/${chemical.id}`, { qty: -5 }), 400);
  });

  test('PUT /chemicals/{id} with a used name returns 409', async ({ api, factory }) => {
    const other = await factory.chemical();
    expectError(await api.put(`/chemicals/${other.id}`, { name: chemical.name }), 409);
  });

  test('DELETE /chemicals/{id} hides the chemical', async ({ api, factory }) => {
    const target = await factory.chemical();
    expectSuccess(await api.delete(`/chemicals/${target.id}`));
    expectError(await api.get(`/chemicals/${target.id}`), 404);
  });

  test('an unknown id returns 404', async ({ api }) => {
    expectError(await api.get(`/chemicals/${NIL_UUID}`), 404);
    expectError(await api.put(`/chemicals/${NIL_UUID}`, { formula: 'KCl' }), 404);
    expectError(await api.delete(`/chemicals/${NIL_UUID}`), 404);
  });
});
