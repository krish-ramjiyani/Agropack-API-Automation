const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, uid, MISSING_ID } = require('../../src/factory');

requireLogin();

test.describe('Product Master', () => {
  let parents;
  let product;
  test.beforeAll(async ({ factory }) => {
    parents = await factory.productParents();
    product = await factory.product(parents);
  });

  test('POST /product-master creates a product with its associations', async ({ factory }) => {
    const created = await factory.product(parents);
    expect(created).toMatchObject({
      id: expect.any(Number),
      is_active: true,
      company: { id: parents.company_id },
      instrument: { id: parents.instrument_id },
      unit: { id: parents.unit_id },
    });
  });

  test('POST /product-master with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/product-master', {}), 400);
    expectError(await api.post('/product-master', build.product({ ...parents, per_box: -1 })), 400);
  });

  test('POST /product-master with a used name returns 409, ignoring case', async ({ api }) => {
    expectError(await api.post('/product-master', build.product({ ...parents, name: product.name.toLowerCase() })), 409);
  });

  test('POST /product-master with a used format_no in the same company returns 409', async ({ api }) => {
    expectError(await api.post('/product-master', build.product({ ...parents, format_no: product.format_no })), 409);
  });

  test('POST /product-master allows the same format_no in another company', async ({ factory }) => {
    const company = await factory.company();
    const created = await factory.product({ ...parents, company_id: company.id, format_no: product.format_no });
    expect(created.format_no).toBe(product.format_no);
  });

  test('GET /product-master returns a page', async ({ api }) => {
    expectPage(await api.get('/product-master', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /product-master filters by company and active flag', async ({ api }) => {
    const rows = expectPage(await api.get('/product-master', { company_id: parents.company_id, is_active: 'true' }));
    expectFiltered(rows, product.id, (row) => row.company_id === parents.company_id && row.is_active === true);
  });

  test('GET /product-master/{id} returns the product', async ({ api }) => {
    expect(expectSuccess(await api.get(`/product-master/${product.id}`))).toMatchObject({ id: product.id, name: product.name });
  });

  test('PUT /product-master/{id} updates the product', async ({ api }) => {
    const packSize = `1L ${uid()}`;
    expectSuccess(await api.put(`/product-master/${product.id}`, { pack_size: packSize }));
    expect(expectSuccess(await api.get(`/product-master/${product.id}`)).pack_size).toBe(packSize);
  });

  test('PUT /product-master/{id} with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/product-master/${product.id}`, {}), 400);
  });

  test('PUT /product-master/{id} with a used name returns 409', async ({ api, factory }) => {
    const other = await factory.product(parents);
    expectError(await api.put(`/product-master/${other.id}`, { name: product.name }), 409);
  });

  test('PATCH /product-master/{id}/status sets the active flag', async ({ api, factory }) => {
    const target = await factory.product(parents);
    for (const isActive of [false, true]) {
      const data = expectSuccess(await api.patch(`/product-master/${target.id}/status`, { is_active: isActive }));
      expect(data).toMatchObject({ id: target.id, is_active: isActive });
    }
  });

  test('PATCH /product-master/{id}/status without is_active returns 400', async ({ api }) => {
    expectError(await api.patch(`/product-master/${product.id}/status`, {}), 400);
  });

  test('DELETE /product-master/{id} hides the product', async ({ api, factory }) => {
    const target = await factory.product(parents);
    expectSuccess(await api.delete(`/product-master/${target.id}`));
    expectError(await api.get(`/product-master/${target.id}`), 404);
  });

  test('an unknown id returns 404', async ({ api }) => {
    const path = `/product-master/${MISSING_ID}`;
    expectError(await api.get(path), 404);
    expectError(await api.put(path, { pack_size: '1L' }), 404);
    expectError(await api.patch(`${path}/status`, { is_active: true }), 404);
    expectError(await api.delete(path), 404);
  });
});
