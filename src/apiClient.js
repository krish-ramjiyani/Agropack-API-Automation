const { request } = require('@playwright/test');
const { baseURL } = require('./config');

/** Thin wrapper over Playwright's request context. Every call resolves to
 *  { status, body, text, method, path } and never throws on a 4xx or 5xx. */
class ApiClient {
  constructor(context) {
    this.context = context;
  }

  static async create(token) {
    return new ApiClient(
      await request.newContext({
        baseURL,
        timeout: 60_000,
        extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      })
    );
  }

  async send(method, path, { data, params } = {}) {
    const response = await this.context.fetch(path, { method, data, params });
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Not JSON: body stays null and the assertions report the raw text.
    }
    return { status: response.status(), body, text, method, path };
  }

  get(path, params) { return this.send('GET', path, { params }); }
  post(path, data, params) { return this.send('POST', path, { data, params }); }
  put(path, data, params) { return this.send('PUT', path, { data, params }); }
  patch(path, data) { return this.send('PATCH', path, { data }); }
  delete(path, params) { return this.send('DELETE', path, { params }); }

  dispose() { return this.context.dispose(); }
}

module.exports = { ApiClient };
