const { expect } = require('@playwright/test');

const describeCall = (res) => `${res.method} ${res.path} -> ${res.status} ${res.text.slice(0, 500)}`;

/** Checks the status and the success envelope, and returns `data`. */
function expectSuccess(res, status = 200) {
  expect(res.status, describeCall(res)).toBe(status);
  expect(res.body, describeCall(res)).toMatchObject({ success: true });
  return res.body.data;
}

/** Checks the status and the error envelope, and returns `message`.
 *  `statusCode` is not checked: the API leaves it out of some errors. */
function expectError(res, status) {
  expect(res.status, describeCall(res)).toBe(status);
  expect(res.body, describeCall(res)).toMatchObject({ success: false, message: expect.any(String) });
  expect(res.body.message.length, 'error message should not be empty').toBeGreaterThan(0);
  return res.body.message;
}

/** Checks a paginated response and returns its rows. */
function expectPage(res, { page = 1, limit } = {}) {
  const { data, pagination } = expectSuccess(res);
  expect(Array.isArray(data), 'data.data should be an array').toBe(true);
  expect(Number(pagination.currentPage)).toBe(page);
  expect(Number(pagination.totalItems)).toBeGreaterThanOrEqual(data.length);
  expect(Number(pagination.totalPages)).toBeGreaterThanOrEqual(data.length ? 1 : 0);
  if (limit) {
    expect(Number(pagination.limit)).toBe(limit);
    expect(data.length).toBeLessThanOrEqual(limit);
  }
  return data;
}

/** Checks that a filter returned the expected row and only matching rows. */
function expectFiltered(rows, id, matches) {
  expect(rows.map((row) => row.id), 'the filtered list should contain the test record').toContain(id);
  for (const row of rows) expect(matches(row), `unexpected row: ${JSON.stringify(row)}`).toBe(true);
}

module.exports = { expectSuccess, expectError, expectPage, expectFiltered };
