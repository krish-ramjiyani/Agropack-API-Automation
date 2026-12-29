# AgroPack API automation

Playwright tests (JavaScript) for the 77 endpoints in the
[AgroPack Swagger document](https://agropack-backend-1.onrender.com/api-docs/#/).

## Setup

1. Run `npm install`. No browser download is needed.
2. Copy `.env.example` to `.env`.
3. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to a **superadmin** account.

## Run

| Command | What it runs |
|---|---|
| `npm test` | Everything |
| `npm run test:public` | Tests that need no login: 401 checks, login validation, Swagger contract |
| `npm run test:auth` | Login, then all module tests |
| `npx playwright test units` | One module |
| `npm run report` | Opens the HTML report of the last run |

Without credentials in `.env`, the authenticated tests are skipped. If the login fails, they do not run.

## Test data

The authenticated tests write to the database behind `BASE_URL`. Do not run them against production.

- Test records have names, codes or keys that start with `QA` or `qa`, and are deleted after the run.
- **Batches stay in the database**, because the API cannot delete them. A full run leaves about 10.
- Deleted units, users, companies, instruments, chemicals and products are soft-deleted, so their rows remain.
- Existing records are never changed.

## Structure

| Path | Purpose |
|---|---|
| `src/apiClient.js` | HTTP client used by all tests |
| `src/assertions.js` | Checks for the success, error and pagination formats |
| `src/factory.js` | Builds valid request bodies, creates records and cleans them up |
| `src/fixtures.js` | The `anon`, `api` and `factory` fixtures |
| `src/endpoints.js` | List of all endpoints, used for the 401 and contract tests |
| `tests/public/` | Tests without a login |
| `tests/authenticated/` | One file per module, plus role permissions |

When an endpoint is added to Swagger, the contract test fails. Add the endpoint to
`src/endpoints.js` and write tests for it.

## Not covered

A successful `GET /users/validate-reset-token` and `POST /users/reset-password` need the token
from a real reset email. Only their error cases are tested.
