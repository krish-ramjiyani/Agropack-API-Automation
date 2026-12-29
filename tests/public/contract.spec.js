const { test, expect } = require('../../src/fixtures');
const { endpoints } = require('../../src/endpoints');

/** Reads the OpenAPI document that is embedded in swagger-ui-init.js. */
function parseSwagger(script) {
  const start = script.indexOf('{', script.indexOf('"swaggerDoc"'));
  let depth = 0;
  let inString = false;
  for (let i = start; i < script.length; i++) {
    const char = script[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return JSON.parse(script.slice(start, i + 1));
  }
  throw new Error('No OpenAPI document found in swagger-ui-init.js');
}

test('Swagger lists exactly the endpoints this suite knows about', async ({ anon }) => {
  const res = await anon.get('/api-docs/swagger-ui-init.js');
  expect(res.status).toBe(200);
  const verbs = ['get', 'post', 'put', 'patch', 'delete'];
  const documented = Object.entries(parseSwagger(res.text).paths).flatMap(([path, item]) =>
    Object.keys(item).filter((key) => verbs.includes(key)).map((verb) => `${verb.toUpperCase()} ${path}`)
  );
  expect(documented.sort()).toEqual(endpoints.map((e) => `${e.method} ${e.path}`).sort());
});

test('an unknown route returns 404 as JSON', async ({ anon }) => {
  const res = await anon.get('/no-such-route');
  expect(res.status).toBe(404);
  expect(res.body).toMatchObject({ success: false });
});

test('malformed JSON returns 400 without leaking a stack trace', async ({ anon }) => {
  const response = await anon.context.post('/users/login', {
    headers: { 'Content-Type': 'application/json' },
    data: Buffer.from('{bad'),
  });
  expect(response.status()).toBe(400);
  expect(await response.text()).not.toContain('node_modules');
});
