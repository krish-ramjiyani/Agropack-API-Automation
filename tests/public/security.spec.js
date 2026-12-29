const { test } = require('../../src/fixtures');
const { expectError } = require('../../src/assertions');
const { endpoints } = require('../../src/endpoints');
const { ApiClient } = require('../../src/apiClient');

// Id 0 and empty bodies: if an endpoint were left unprotected, nothing real is touched.
const fillPath = (path) => path.replace(/\{\w+\}/g, '0');
const protectedEndpoints = endpoints.filter((e) => !e.public);
const bodyFor = (method) => (['GET', 'DELETE'].includes(method) ? undefined : {});

test.describe('no token returns 401', () => {
  for (const { method, path } of protectedEndpoints) {
    test(`${method} ${path}`, async ({ anon }) => {
      expectError(await anon.send(method, fillPath(path), { data: bodyFor(method) }), 401);
    });
  }
});

test.describe('invalid token returns 401', () => {
  let client;
  test.beforeAll(async () => { client = await ApiClient.create('not.a.token'); });
  test.afterAll(() => client.dispose());

  for (const { method, path } of protectedEndpoints) {
    test(`${method} ${path}`, async () => {
      expectError(await client.send(method, fillPath(path), { data: bodyFor(method) }), 401);
    });
  }
});
