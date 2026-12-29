const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, uid, MISSING_ID } = require('../../src/factory');

requireLogin();

test.describe('Companies', () => {
  let company;
  test.beforeAll(async ({ factory }) => { company = await factory.company(); });

  test('POST /companies creates a company and stores the code in uppercase', async ({ factory }) => {
    const code = `qa_${uid().toLowerCase()}`;
    const created = await factory.company({ code });
    expect(created).toMatchObject({ id: expect.any(Number), code: code.toUpperCase(), status: 'active' });
  });

  test('POST /companies without required fields returns 422', async ({ api }) => {
    expectError(await api.post('/companies', {}), 422);
  });

  test('POST /companies with an invalid contact email returns 422', async ({ api }) => {
    expectError(await api.post('/companies', build.company({ contact_email: 'not-an-email' })), 422);
  });

  test('POST /companies with a used name or code returns 409', async ({ api }) => {
    expectError(await api.post('/companies', build.company({ name: company.name })), 409);
    expectError(await api.post('/companies', build.company({ code: company.code })), 409);
  });

  test('GET /companies returns a page', async ({ api }) => {
    expectPage(await api.get('/companies', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /companies searches and filters', async ({ api, factory }) => {
    const active = await factory.company();
    const rows = expectPage(await api.get('/companies', { search: active.code, status: 'active' }));
    expectFiltered(rows, active.id, (row) => row.status === 'active');
  });

  test('GET /companies/{id} returns the company', async ({ api }) => {
    expect(expectSuccess(await api.get(`/companies/${company.id}`))).toMatchObject({ id: company.id, name: company.name });
  });

  test('PUT /companies/{id} updates the company', async ({ api }) => {
    expectSuccess(await api.put(`/companies/${company.id}`, { contact_person: 'QA Updated' }));
    expect(expectSuccess(await api.get(`/companies/${company.id}`)).contact_person).toBe('QA Updated');
  });

  test('PUT /companies/{id} with an invalid status returns 422', async ({ api }) => {
    expectError(await api.put(`/companies/${company.id}`, { status: 'unknown' }), 422);
  });

  test('PUT /companies/{id} with a used code returns 409', async ({ api, factory }) => {
    const other = await factory.company();
    expectError(await api.put(`/companies/${other.id}`, { code: company.code }), 409);
  });

  test('PATCH /companies/{id}/toggle-status flips the status both ways', async ({ api, factory }) => {
    const target = await factory.company({ status: 'active' });
    const path = `/companies/${target.id}/toggle-status`;
    expect(expectSuccess(await api.patch(path)).status).toBe('inactive');
    expect(expectSuccess(await api.patch(path)).status).toBe('active');
  });

  test('DELETE /companies/{id} hides the company', async ({ api, factory }) => {
    const target = await factory.company();
    expectSuccess(await api.delete(`/companies/${target.id}`));
    expectError(await api.get(`/companies/${target.id}`), 404);
  });

  test('an unknown id returns 404', async ({ api }) => {
    const path = `/companies/${MISSING_ID}`;
    expectError(await api.get(path), 404);
    expectError(await api.put(path, { city: 'Surat' }), 404);
    expectError(await api.patch(`${path}/toggle-status`), 404);
    expectError(await api.delete(path), 404);
  });
});
