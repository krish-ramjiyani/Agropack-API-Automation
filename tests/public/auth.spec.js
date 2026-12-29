const { test, expect } = require('../../src/fixtures');
const { expectError, expectSuccess } = require('../../src/assertions');
const { STRONG_PASSWORD, uid } = require('../../src/factory');

// example.com is reserved, so no real person can receive mail from these tests.
const unknownEmail = () => `qa.unknown.${uid().toLowerCase()}@example.com`;

test.describe('POST /users/login', () => {
  const invalidBodies = {
    'empty body': {},
    'missing email': { password: STRONG_PASSWORD },
    'missing password': { email: 'qa@example.com' },
    'invalid email format': { email: 'not-an-email', password: STRONG_PASSWORD },
  };
  for (const [name, body] of Object.entries(invalidBodies)) {
    test(`${name} returns 400`, async ({ anon }) => {
      expectError(await anon.post('/users/login', body), 400);
    });
  }

  test('unknown account returns 400', async ({ anon }) => {
    expectError(await anon.post('/users/login', { email: unknownEmail(), password: STRONG_PASSWORD }), 400);
  });
});

test.describe('GET /users/check-email', () => {
  test('unregistered email returns exists=false', async ({ anon }) => {
    expect(expectSuccess(await anon.get('/users/check-email', { email: unknownEmail() })).exists).toBe(false);
  });

  test('missing email returns 400', async ({ anon }) => {
    expectError(await anon.get('/users/check-email'), 400);
  });
});

test.describe('POST /users/forgot-password', () => {
  test('unknown email still returns 200', async ({ anon }) => {
    expectSuccess(await anon.post('/users/forgot-password', { email: unknownEmail() }));
  });

  test('invalid email format returns 400', async ({ anon }) => {
    expectError(await anon.post('/users/forgot-password', { email: 'not-an-email' }), 400);
  });

  test('missing email returns 400', async ({ anon }) => {
    expectError(await anon.post('/users/forgot-password', {}), 400);
  });
});

test.describe('GET /users/validate-reset-token', () => {
  test('unknown token returns 400', async ({ anon }) => {
    expectError(await anon.get('/users/validate-reset-token', { token: 'not-a-real-token' }), 400);
  });

  test('missing token returns 400', async ({ anon }) => {
    expectError(await anon.get('/users/validate-reset-token'), 400);
  });
});

test.describe('POST /users/reset-password', () => {
  test('unknown token returns 400', async ({ anon }) => {
    const message = expectError(
      await anon.post('/users/reset-password', { token: 'not-a-real-token', password: STRONG_PASSWORD }), 400);
    expect(message, 'the token should be rejected, not the password').not.toMatch(/^password must/i);
  });

  test('weak password returns 400', async ({ anon }) => {
    expectError(await anon.post('/users/reset-password', { token: 'not-a-real-token', password: '123' }), 400);
  });

  test('missing token returns 400', async ({ anon }) => {
    expectError(await anon.post('/users/reset-password', { password: STRONG_PASSWORD }), 400);
  });
});
