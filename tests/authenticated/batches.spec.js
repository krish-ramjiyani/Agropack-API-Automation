const { test, expect, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError, expectPage, expectFiltered } = require('../../src/assertions');
const { build, uid, MISSING_ID, NIL_UUID } = require('../../src/factory');

requireLogin();

// The API cannot delete batches, so each run leaves its "QA..." batches in the database.
const MISSING_BATCH = 'BATCH-19700101-9999';
const qcRow = { testName: 'pH Value', bisSpec: '6.5 - 7.5', companySpec: '6.8 - 7.2', resultValue: '7.0', isWithinSpec: true };

let product;
let chemical;
let chemist;

test.beforeAll(async ({ factory }) => {
  product = await factory.product();
  chemical = await factory.chemical({ qty: 100 });
  chemist = await factory.user({ role: 'lab_chemist', unit_id: product.unit_id });
  await factory.recipeMaterial(product.id, chemical.id, { recipe_pct: 10 });
});

const receiving = () => ({
  sample_provided_by: chemist.id,
  sample_received_by: chemist.id,
  sample_received_date: '2026-04-28',
  sample_received_time: '09:30',
});

/** Creates a batch and moves it forward to the given status. */
async function batchIn(status, { api, factory }) {
  const batch = await factory.batch(product, chemical);
  if (status === 'new') return batch;
  expectSuccess(await api.post(`/batches/${batch.id}/receive`, receiving()));
  if (status === 'receiving') return batch;
  expectSuccess(await api.post(`/batches/${batch.id}/start`));
  return batch;
}

const statusOf = async (api, id) => expectSuccess(await api.get(`/batches/${id}`)).status;

test.describe('Batches: create and read', () => {
  let batch;
  test.beforeAll(async ({ factory }) => { batch = await factory.batch(product, chemical); });

  test('GET /batches/generate-batch-no previews a number for the unit', async ({ api }) => {
    const { batch_no: batchNo } = expectSuccess(await api.get('/batches/generate-batch-no', { unit_id: product.unit_id }));
    expect(batchNo).toMatch(/^QA\d{5,}$/);
  });

  test('GET /batches/generate-batch-no without unit_id returns 400', async ({ api }) => {
    expectError(await api.get('/batches/generate-batch-no'), 400);
  });

  test('POST /batches/validate-basic-info accepts valid data', async ({ api }) => {
    const { materials, ...basicInfo } = build.batch(product, chemical);
    const data = expectSuccess(await api.post('/batches/validate-basic-info', basicInfo));
    expect(data).toMatchObject({ product: { id: product.id }, unit: { id: product.unit_id }, batch_no: basicInfo.batch_no });
  });

  test('POST /batches/validate-basic-info rejects bad data', async ({ api }) => {
    const path = '/batches/validate-basic-info';
    const { materials, ...basicInfo } = build.batch(product, chemical);
    expectError(await api.post(path, {}), 400);
    expectError(await api.post(path, { ...basicInfo, exp_date: '2020-01-01' }), 400);
    expectError(await api.post(path, { ...basicInfo, product_id: MISSING_ID }), 404);
  });

  test('GET /batches/recipe-template calculates the quantities', async ({ api }) => {
    const { materials } = expectSuccess(
      await api.get('/batches/recipe-template', { product_id: product.id, batch_size_kg: 55 }));
    expect(materials).toHaveLength(1);
    expect(materials[0].chemical_id).toBe(chemical.id);
    expect(Number(materials[0].qty_required)).toBeCloseTo(5.5, 3); // 10% of 55 kg
  });

  test('GET /batches/recipe-template rejects a missing or unknown product', async ({ api }) => {
    expectError(await api.get('/batches/recipe-template'), 400);
    expectError(await api.get('/batches/recipe-template', { product_id: MISSING_ID }), 404);
  });

  test('POST /batches creates a batch in status new', async ({ factory }) => {
    const created = await factory.batch(product, chemical);
    expect(created).toMatchObject({ id: expect.stringMatching(/^BATCH-\d{8}-\d+$/), status: 'new', unit_id: product.unit_id });
    expect(created.batchProduct.name).toBe(product.name);
    expect(created.recipes).toHaveLength(1);
    expect(created.timeline.length).toBeGreaterThan(0);
  });

  test('POST /batches with invalid data returns 400', async ({ api }) => {
    expectError(await api.post('/batches', {}), 400);
    expectError(await api.post('/batches', build.batch(product, chemical, { materials: [] })), 400);
    expectError(await api.post('/batches', build.batch(product, chemical, { exp_date: '2020-01-01' })), 400);
  });

  test('POST /batches with an unknown product returns 404', async ({ api }) => {
    expectError(await api.post('/batches', build.batch(product, chemical, { product_id: MISSING_ID })), 404);
  });

  test('POST /batches with a used batch_no returns 409', async ({ api }) => {
    expectError(await api.post('/batches', build.batch(product, chemical, { batch_no: batch.batch_no })), 409);
  });

  test('GET /batches returns a page', async ({ api }) => {
    expectPage(await api.get('/batches', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /batches searches and filters', async ({ api }) => {
    const rows = expectPage(await api.get('/batches', { search: batch.batch_no, status: 'new', unit_id: product.unit_id }));
    expectFiltered(rows, batch.id, (row) => row.status === 'new' && row.unit_id === product.unit_id);
  });

  test('GET /batches/{id} returns the full batch', async ({ api }) => {
    expect(expectSuccess(await api.get(`/batches/${batch.id}`))).toMatchObject({
      id: batch.id, batch_no: batch.batch_no, recipes: expect.any(Array), timeline: expect.any(Array),
    });
  });

  test('GET /batch-display returns a page', async ({ api }) => {
    expectPage(await api.get('/batch-display', { page: 1, limit: 5 }), { limit: 5 });
  });

  test('GET /batch-display filters by unit', async ({ api }) => {
    const rows = expectPage(await api.get('/batch-display', { unit_id: product.unit_id, search: batch.batch_no }));
    expectFiltered(rows, batch.id, (row) => row.unit_id === product.unit_id);
  });

  test('GET /batch-display/board returns all five columns in order', async ({ api }) => {
    const { columns } = expectSuccess(await api.get('/batch-display/board', { unit_id: product.unit_id }));
    expect(columns.map((column) => column.status)).toEqual(['new', 'receiving', 'in_progress', 'pass', 'fail']);
    for (const column of columns) expect(column.count).toBe(column.batches.length);
    expect(columns[0].batches.map((row) => row.id)).toContain(batch.id);
  });

  test('GET /batch-display/board returns one column when filtered by status', async ({ api }) => {
    const { columns } = expectSuccess(await api.get('/batch-display/board', { status: 'new', unit_id: product.unit_id }));
    expect(columns.map((column) => column.status)).toEqual(['new']);
  });

  test('GET /batch-display/{id} returns the full batch', async ({ api }) => {
    expect(expectSuccess(await api.get(`/batch-display/${batch.id}`))).toMatchObject({ id: batch.id, batch_no: batch.batch_no });
  });

  test('an unknown batch returns 404', async ({ api }) => {
    expectError(await api.get(`/batches/${MISSING_BATCH}`), 404);
    expectError(await api.get(`/batch-display/${MISSING_BATCH}`), 404);
  });
});

test.describe('Batches: status transitions', () => {
  test('GET /batches/receiving/users lists the allowed roles', async ({ api }) => {
    const users = async (dropdown) => expectSuccess(await api.get('/batches/receiving/users', { dropdown }));
    expectFiltered(await users('received_by'), chemist.id, (row) => row.role === 'lab_chemist');
    expectFiltered(await users('provided_by'), chemist.id,
      (row) => ['superadmin', 'qc_head', 'lab_chemist'].includes(row.role));
  });

  test('GET /batches/receiving/users with a bad dropdown returns 400', async ({ api }) => {
    expectError(await api.get('/batches/receiving/users'), 400);
    expectError(await api.get('/batches/receiving/users', { dropdown: 'unknown' }), 400);
  });

  test('full cycle: new, receiving, in_progress, fail, reopened, pass', async ({ api, factory }) => {
    const { id } = await factory.batch(product, chemical);

    expectSuccess(await api.post(`/batches/${id}/receive`, receiving()));
    expect(await statusOf(api, id)).toBe('receiving');

    expectSuccess(await api.post(`/batches/${id}/start`));
    expect(await statusOf(api, id)).toBe('in_progress');

    expectSuccess(await api.post(`/batch-display/${id}/qc-results`, { results: [qcRow] }));
    expectSuccess(await api.post(`/batches/${id}/qc-approval`, { qc_result: 'fail', qc_remarks: 'QA automation' }));
    expect(await statusOf(api, id)).toBe('fail');

    expectSuccess(await api.post(`/batches/${id}/reopen`));
    expect(expectSuccess(await api.get(`/batches/${id}`))).toMatchObject({ status: 'in_progress', qc_result: null, qc_remarks: null });

    expectSuccess(await api.post(`/batches/${id}/qc-approval`, { qc_result: 'pass' }));
    expect(await statusOf(api, id)).toBe('pass');
  });

  test('a new batch cannot be started, approved or reopened', async ({ api, factory }) => {
    const { id } = await factory.batch(product, chemical);
    expectError(await api.post(`/batches/${id}/start`), 422);
    expectError(await api.post(`/batches/${id}/qc-approval`, { qc_result: 'pass' }), 422);
    expectError(await api.post(`/batches/${id}/reopen`), 422);
    expect(await statusOf(api, id)).toBe('new');
  });

  test('POST /batches/{id}/receive rejects invalid data and a second call', async ({ api, factory }) => {
    const { id } = await factory.batch(product, chemical);
    const path = `/batches/${id}/receive`;
    expectError(await api.post(path, {}), 400);
    expectError(await api.post(path, { ...receiving(), sample_received_by: MISSING_ID }), 400);
    expectSuccess(await api.post(path, receiving()));
    expectError(await api.post(path, receiving()), 422);
  });

  test('POST /batches/{id}/qc-approval rejects a bad verdict and missing QC rows', async ({ api, factory }) => {
    const { id } = await batchIn('in_progress', { api, factory });
    expectError(await api.post(`/batches/${id}/qc-approval`, { qc_result: 'unknown' }), 400);
    expectError(await api.post(`/batches/${id}/qc-approval`, { qc_result: 'pass' }), 422);
  });

  test('a transition on an unknown batch returns 404', async ({ api }) => {
    expectError(await api.post(`/batches/${MISSING_BATCH}/receive`, receiving()), 404);
    expectError(await api.post(`/batches/${MISSING_BATCH}/start`), 404);
    expectError(await api.post(`/batches/${MISSING_BATCH}/qc-approval`, { qc_result: 'pass' }), 404);
    expectError(await api.post(`/batches/${MISSING_BATCH}/reopen`), 404);
  });
});

test.describe('Batches: QC results', () => {
  test('POST /batch-display/{id}/qc-results creates, then updates a row', async ({ api, factory }) => {
    const { id } = await batchIn('in_progress', { api, factory });
    const path = `/batch-display/${id}/qc-results`;
    const [row] = expectSuccess(await api.post(path, { results: [qcRow] }));

    const resultValue = `7.1 ${uid()}`;
    expectSuccess(await api.post(path, { results: [{ ...qcRow, id: row.id, resultValue }] }));
    expect(await statusOf(api, id), 'saving rows alone should not change the status').toBe('in_progress');
    const detail = await api.get(`/batch-display/${id}`);
    expectSuccess(detail);
    expect(detail.text).toContain(resultValue);
  });

  test('POST /batch-display/{id}/qc-results with qc_result also finalises the batch', async ({ api, factory }) => {
    const { id } = await batchIn('in_progress', { api, factory });
    const data = expectSuccess(await api.post(`/batch-display/${id}/qc-results`, { results: [qcRow], qc_result: 'pass' }));
    expect(data.savedResults).toHaveLength(1);
    expect(await statusOf(api, id)).toBe('pass');
  });

  test('POST /batch-display/{id}/qc-results cannot finalise without rows', async ({ api, factory }) => {
    const { id } = await batchIn('in_progress', { api, factory });
    expectError(await api.post(`/batch-display/${id}/qc-results`, { results: [], qc_result: 'pass' }), 422);
  });

  test('QC chemicals deduct stock, replace it and refund it', async ({ api, factory }) => {
    const stockItem = await factory.chemical({ qty: 100 });
    const stock = async () => Number(expectSuccess(await api.get(`/chemicals/${stockItem.id}`)).qty);
    const { id } = await batchIn('in_progress', { api, factory });
    const [row] = expectSuccess(await api.post(`/batch-display/${id}/qc-results`, { results: [qcRow] }));
    const path = `/batch-display/${id}/qc-results/${row.id}/chemicals`;
    const use = (qty, chemicalId = stockItem.id) => ({ chemicals: [{ chemical_id: chemicalId, qty, qty_unit: 'kg' }] });

    expect(expectSuccess(await api.post(path, use(2.5))).count).toBe(1);
    expect(await stock()).toBeCloseTo(97.5, 3);
    const saved = expectSuccess(await api.get(path));
    expect(saved).toHaveLength(1);
    expect(saved[0].chemical_id).toBe(stockItem.id);

    expectSuccess(await api.post(path, use(4)));
    expect(await stock(), 'the first 2.5 should be refunded').toBeCloseTo(96, 3);

    expectError(await api.post(path, use(1000)), 422);
    expectError(await api.post(path, use(1, NIL_UUID)), 404);
    expect(await stock(), 'a failed save should change nothing').toBeCloseTo(96, 3);

    expectSuccess(await api.post(path, { chemicals: [] }));
    expect(await stock()).toBeCloseTo(100, 3);
    expect(expectSuccess(await api.get(path))).toEqual([]);
  });
});
