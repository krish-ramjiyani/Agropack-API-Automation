const { request } = require('@playwright/test');
const { baseURL } = require('./config');

// Render puts idle servers to sleep. Wake the server once here so that the
// first test does not time out.
module.exports = async () => {
  const context = await request.newContext({ baseURL });
  try {
    await context.get('/users/me', { timeout: 120_000 });
  } catch (error) {
    throw new Error(`The API at ${baseURL} is not reachable: ${error.message}`);
  } finally {
    await context.dispose();
  }
};
