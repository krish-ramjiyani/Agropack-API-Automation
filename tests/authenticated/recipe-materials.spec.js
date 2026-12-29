const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { MISSING_ID, NIL_UUID } = require('../../src/factory');

requireLogin();

test.describe('Recipe Materials', () => {
  let parents;
  let product;
  let chemical;
  let material;
  test.beforeAll(async ({ factory }) => {
    parents = await factory.productParents();
    product = await factory.product(parents);
    chemical = await factory.chemical();
    material = await factory.recipeMaterial(product.id, chemical.id);
  });

  test('POST /recipe-materials adds a row', async ({ factory }) => {
    const created = await factory.recipeMaterial(product.id, chemical.id, { step_no: 2, recipe_pct: 25 });
    expect(created).toMatchObject({ product_id: product.id, chemical_id: chemical.id, step_no: 2 });
    expect(Number(created.recipe_pct)).toBe(25);
  });

  test('POST /recipe-materials with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/recipe-materials', {}), 400);
    expectError(await api.post('/recipe-materials', { product_id: product.id, recipe_pct: 101 }), 400);
  });

  test('POST /recipe-materials with an unknown product or chemical returns 404', async ({ api }) => {
    expectError(await api.post('/recipe-materials', { product_id: MISSING_ID }), 404);
    expectError(await api.post('/recipe-materials', { product_id: product.id, chemical_id: NIL_UUID }), 404);
  });

  test('GET /recipe-materials returns a page', async ({ api }) => {
    expectPage(await api.get('/recipe-materials', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /recipe-materials filters by product', async ({ api }) => {
    const rows = expectPage(await api.get('/recipe-materials', { product_id: product.id }));
    expectFiltered(rows, material.id, (row) => row.product_id === product.id);
  });

  test('GET /recipe-materials/{id} returns the row with its associations', async ({ api }) => {
    expect(expectSuccess(await api.get(`/recipe-materials/${material.id}`)))
      .toMatchObject({ id: material.id, chemical: { id: chemical.id }, product: { id: product.id } });
  });

  test('PUT /recipe-materials/{id} updates the row', async ({ api }) => {
    expectSuccess(await api.put(`/recipe-materials/${material.id}`, { recipe_pct: 15 }));
    expect(Number(expectSuccess(await api.get(`/recipe-materials/${material.id}`)).recipe_pct)).toBe(15);
  });

  test('PUT /recipe-materials/{id} with an empty body returns 400', async ({ api }) => {
    expectError(await api.put(`/recipe-materials/${material.id}`, {}), 400);
  });

  test('DELETE /recipe-materials/{id} removes the row', async ({ api, factory }) => {
    const target = await factory.recipeMaterial(product.id, chemical.id, { step_no: 9 });
    expectSuccess(await api.delete(`/recipe-materials/${target.id}`));
    expectError(await api.get(`/recipe-materials/${target.id}`), 404);
  });

  test('GET /recipe-materials/product/{productId} is an empty array without a recipe', async ({ api, factory }) => {
    const empty = await factory.product(parents);
    expect(expectSuccess(await api.get(`/recipe-materials/product/${empty.id}`))).toEqual([]);
  });

  test('PUT /recipe-materials/product/{productId}/recipe replaces the whole recipe', async ({ api, factory }) => {
    const target = await factory.product(parents);
    const path = `/recipe-materials/product/${target.id}`;
    const first = { chemical_id: chemical.id, recipe_pct: 30, is_qs: false, qty_unit: 'kg' };
    const second = { chemical_id: chemical.id, is_qs: true, qty_unit: 'kg' };

    expectSuccess(await api.put(`${path}/recipe`, { materials: [first, second] }));
    const rows = expectSuccess(await api.get(path));
    expect(rows.map((row) => row.step_no), 'step_no should default to index + 1').toEqual([1, 2]);

    expectSuccess(await api.put(`${path}/recipe`, { materials: [first] }));
    expect(expectSuccess(await api.get(path))).toHaveLength(1);
    expectSuccess(await api.delete(path)); // recipe rows are not removed with their product
  });

  test('PUT /recipe-materials/product/{productId}/recipe rejects bad input', async ({ api }) => {
    const path = `/recipe-materials/product/${product.id}/recipe`;
    expectError(await api.put(path, { materials: [] }), 400);
    expectError(await api.put(path, { materials: [{ chemical_id: NIL_UUID, recipe_pct: 5 }] }), 404);
  });

  test('DELETE /recipe-materials/product/{productId} removes all rows', async ({ api, factory }) => {
    const target = await factory.product(parents);
    await factory.recipeMaterial(target.id, chemical.id, { step_no: 1 });
    await factory.recipeMaterial(target.id, chemical.id, { step_no: 2 });
    const path = `/recipe-materials/product/${target.id}`;
    expect(expectSuccess(await api.delete(path)).deleted_count).toBe(2);
    expect(expectSuccess(await api.get(path))).toEqual([]);
  });

  test('an unknown id returns 404', async ({ api }) => {
    expectError(await api.get(`/recipe-materials/${MISSING_ID}`), 404);
    expectError(await api.put(`/recipe-materials/${MISSING_ID}`, { recipe_pct: 5 }), 404);
    expectError(await api.delete(`/recipe-materials/${MISSING_ID}`), 404);
    expectError(await api.get(`/recipe-materials/product/${MISSING_ID}`), 404);
    expectError(await api.delete(`/recipe-materials/product/${MISSING_ID}`), 404);
  });
});
