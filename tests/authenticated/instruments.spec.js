const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, MISSING_ID } = require('../../src/factory');

requireLogin();

test.describe('Instruments', () => {
  let unit;
  let instrument;
  test.beforeAll(async ({ factory }) => {
    unit = await factory.unit();
    instrument = await factory.instrument({ unit_id: unit.id });
  });

  test('POST /instruments creates an instrument in a unit', async ({ factory }) => {
    const created = await factory.instrument({ unit_id: unit.id });
    expect(created).toMatchObject({ id: expect.any(Number), unit_id: unit.id, status: 'active' });
  });

  test('POST /instruments without a status defaults to operational', async ({ factory }) => {
    expect((await factory.instrument({ status: undefined })).status).toBe('operational');
  });

  test('POST /instruments with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/instruments', {}), 400);
    expectError(await api.post('/instruments', build.instrument({ status: 'unknown' })), 400);
  });

  test('POST /instruments with an unknown unit returns 404', async ({ api }) => {
    expectError(await api.post('/instruments', build.instrument({ unit_id: MISSING_ID })), 404);
  });

  test('POST /instruments with a used name returns 409', async ({ api }) => {
    expectError(await api.post('/instruments', build.instrument({ name: instrument.name })), 409);
  });

  test('GET /instruments returns a page', async ({ api }) => {
    expectPage(await api.get('/instruments', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /instruments filters by unit', async ({ api }) => {
    const rows = expectPage(await api.get('/instruments', { unit_id: unit.id, search: instrument.name }));
    expectFiltered(rows, instrument.id, (row) => row.unit_id === unit.id);
  });

  test('GET /instruments/{id} returns the instrument with its unit', async ({ api }) => {
    expect(expectSuccess(await api.get(`/instruments/${instrument.id}`)))
      .toMatchObject({ id: instrument.id, name: instrument.name, unit: { id: unit.id } });
  });

  test('PUT /instruments/{id} updates the instrument', async ({ api }) => {
    expectSuccess(await api.put(`/instruments/${instrument.id}`, { type: 'Mass Spectrometry' }));
    expect(expectSuccess(await api.get(`/instruments/${instrument.id}`)).type).toBe('Mass Spectrometry');
  });

  test('PUT /instruments/{id} with unit_id null unassigns the unit', async ({ api, factory }) => {
    const target = await factory.instrument({ unit_id: unit.id });
    expectSuccess(await api.put(`/instruments/${target.id}`, { unit_id: null }));
    expect(expectSuccess(await api.get(`/instruments/${target.id}`)).unit_id).toBeNull();
  });

  test('PUT /instruments/{id} with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/instruments/${instrument.id}`, {}), 400);
  });

  test('PUT /instruments/{id} with a used name returns 409', async ({ api, factory }) => {
    const other = await factory.instrument();
    expectError(await api.put(`/instruments/${other.id}`, { name: instrument.name }), 409);
  });

  test('DELETE /instruments/{id} hides the instrument', async ({ api, factory }) => {
    const target = await factory.instrument();
    expectSuccess(await api.delete(`/instruments/${target.id}`));
    expectError(await api.get(`/instruments/${target.id}`), 404);
  });

  test('an unknown id returns 404', async ({ api }) => {
    expectError(await api.get(`/instruments/${MISSING_ID}`), 404);
    expectError(await api.put(`/instruments/${MISSING_ID}`, { type: 'x' }), 404);
    expectError(await api.delete(`/instruments/${MISSING_ID}`), 404);
  });
});
