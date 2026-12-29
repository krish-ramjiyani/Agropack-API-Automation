const { test, requireLogin } = require('../../src/fixtures');
const { expectSuccess, expectError } = require('../../src/assertions');
const { build, MISSING_ID, NIL_UUID, STRONG_PASSWORD } = require('../../src/factory');
const { ApiClient } = require('../../src/apiClient');

requireLogin();

// Endpoints that Swagger limits to superadmin, or to superadmin and qc_head.
// Bodies are valid, so the role is the only reason to refuse them.
const forbiddenForLabChemist = [
  ['POST', '/admin/reset-password', { email: 'qa.nobody@example.com', password: STRONG_PASSWORD }],
  ['POST', '/users', build.user()],
  ['GET', '/companies'],
  ['POST', '/companies', build.company()],
  ['GET', `/companies/${MISSING_ID}`],
  ['PUT', `/companies/${MISSING_ID}`, { city: 'Surat' }],
  ['PATCH', `/companies/${MISSING_ID}/toggle-status`],
  ['DELETE', `/companies/${MISSING_ID}`],
  ['GET', '/settings'],
  ['POST', '/settings', build.setting()],
  ['POST', '/settings/bulk', { settings: [build.setting()] }],
  ['DELETE', `/settings/${MISSING_ID}`],
  ['GET', '/instruments'],
  ['POST', '/instruments', build.instrument()],
  ['DELETE', `/instruments/${MISSING_ID}`],
  ['GET', '/chemicals'],
  ['GET', '/chemicals/reorder-alerts'],
  ['POST', '/chemicals', build.chemical()],
  ['DELETE', `/chemicals/${NIL_UUID}`],
  ['DELETE', `/recipe-materials/${MISSING_ID}`],
  ['DELETE', `/recipe-materials/product/${MISSING_ID}`],
];

const forbiddenForSiteSupervisor = [
  ['GET', '/batch-display'],
  ['GET', '/batch-display/board'],
  ['GET', '/batches/receiving/users?dropdown=provided_by'],
  ['POST', '/batches/BATCH-QA-MISSING/start'],
];

for (const [role, calls] of [['lab_chemist', forbiddenForLabChemist], ['site_supervisor', forbiddenForSiteSupervisor]]) {
  test.describe(`${role} gets 403`, () => {
    let client;
    test.beforeAll(async ({ anon, factory }) => {
      const user = await factory.user({ role });
      const { accessToken } = expectSuccess(await anon.post('/users/login', { email: user.email, password: user.password }));
      client = await ApiClient.create(accessToken);
    });
    test.afterAll(() => client?.dispose());

    for (const [method, path, data] of calls) {
      test(`${method} ${path}`, async () => {
        expectError(await client.send(method, path, { data }), 403);
      });
    }
  });
}
