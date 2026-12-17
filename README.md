# EcoRoute AI

AI-powered smart waste management and municipal intelligence platform

Phase 1 provides a public roadmap, responsive UI components, a dashboard shell and real development health checks. Phase 2 adds MySQL tables, authentication, role checks, administration APIs and React session infrastructure. Phase 3 adds account screens, role dashboards, user and worker management, and read-only municipal inventory. Reporting and AI remain planned. No hardware is required.

[Architecture](docs/ARCHITECTURE.md) · [12-phase roadmap](docs/ROADMAP.md)

## Stack

- frontend uses React 19 with JavaScript, Vite 7, Tailwind CSS 4 via its Vite plugin, React Router, Axios, Lucide, Inter, React Hot Toast, Recharts and React Leaflet.
- backend uses Node.js ES modules, Express 5, mysql2, Zod, Axios, dotenv, CORS, Helmet, Morgan and nodemon.
- ai-service uses FastAPI, Uvicorn, Pydantic, pydantic-settings, python-dotenv, HTTPX and pytest.
- React calls Express. Only Express contacts MySQL and FastAPI.

## Local setup

Tested with Node 24.11.0, npm 11.6.1 and Python 3.14.6. Install MySQL and its command-line client for the database check. Run these commands once from the repository root. Keep existing local configuration if present.

```bash
cp -n frontend/.env.example frontend/.env
cp -n backend/.env.example backend/.env
cp -n ai-service/.env.example ai-service/.env
npm ci --prefix frontend
npm ci --prefix backend
python3 -m venv ai-service/.venv
ai-service/.venv/bin/python -m pip install -r ai-service/requirements.txt
mysql -u root -p < database/init.sql
```

Use a MySQL account with database creation rights for initialization. Set DB_USER and DB_PASSWORD in backend/.env to a local account with access to ecoroute_ai. Adjust DB_HOST and DB_PORT if needed. The example blank password is a placeholder. The apps can start without working database credentials, but the database probe will return 503.

Keep the default URLs for local use. FRONTEND_URL must match the browser origin. VITE_API_BASE_URL points to Express and includes /api. All VITE_ variables are public. AI_SERVICE_URL and AI_SERVICE_TIMEOUT_MS belong only in the backend. Restart after changing environment files.

## Phase 2 setup

Use MySQL 8.0.16 or newer for enforced checks. See [schema, ER diagram and DDL recovery](docs/DATABASE.md). Keep backend/.env private. Copy missing keys from backend/.env.example. Generate JWT_ACCESS_SECRET once with `openssl rand -hex 48` and save the output in the backend environment. Startup rejects secrets under 32 characters or with fewer than 12 distinct characters. Use a unique random value.

- JWT_ACCESS_EXPIRES_IN defaults to 15m and accepts 1m through 60m.
- REFRESH_TOKEN_EXPIRES_DAYS defaults to 7 and accepts 1 through 90.
- COOKIE_SECURE=false supports local HTTP. Production requires true and HTTPS. Keep the frontend and API on the same site for Strict cookies. Set FRONTEND_URL to the exact frontend origin without a trailing slash.
- Set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME for the database initialized above. Use a migration account with DDL privileges and a limited application account at runtime.

From the repository root run the following after database initialization.

```bash
npm run db:migrate --prefix backend
npm run db:seed --prefix backend
```

The runner applies pending versioned SQL files. Seeding is optional and repeatable. It adds five demonstration wards, ten virtual bins and three vehicles marked is_demo. No measurements, predictions or accounts are seeded.

For administrator initialization supply ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD temporarily in the backend environment. Use a unique password of at least 12 characters including lowercase, uppercase and a digit, with a maximum of 72 UTF-8 bytes. Run the command below and remove the three credentials from the environment afterward. An existing email causes the command to fail without changing the account.

```bash
npm run db:admin --prefix backend
```

## Authentication and administration

Send JSON. All POST and PATCH requests under /api/auth require an Origin header matching FRONTEND_URL. Registration creates a citizen. Login returns data.user and data.accessToken and sets an HttpOnly SameSite=Strict cookie. Only the SHA-256 digest of the random refresh token is stored. Refresh consumes that token and creates a new one in one transaction. Concurrent reuse receives 401.

React keeps access tokens in memory, restores the session on page load and shares one pending refresh per tab. An anonymous opening can produce an expected 401. ProtectedRoute redirects anonymous visitors to login and wrong-role visitors to 403. Screens use useAuth and the shared Axios client. Express verifies the Bearer JWT and reloads the account on every protected request. A missing or invalid session returns 401 and insufficient permissions return 403.

Logout revokes the current refresh token. Password changes and deactivation revoke all refresh tokens. Existing access tokens remain valid until expiry if the account is active. Deactivation immediately blocks protected calls while inactive. Rate limits are per IP and per Express process.

| Method | Path | Access and input |
| --- | --- | --- |
| POST | /api/auth/register | Public. fullName, email, password, optional phone (7–15 digits with optional leading +) |
| POST | /api/auth/login | Public. email and password |
| POST | /api/auth/refresh | Refresh cookie |
| POST | /api/auth/logout | Clears cookie |
| GET | /api/auth/me | Bearer profile |
| PATCH | /api/auth/profile | Bearer. fullName or phone, null clears phone |
| PATCH | /api/auth/change-password | Bearer. currentPassword and newPassword |
| GET | /api/wards | Bearer. Available service areas |
| GET | /api/admin/users | Admin. Optional search, role, isActive (true or false), page, limit |
| GET | /api/admin/users/:id | Admin. Account details |
| POST | /api/admin/workers | Admin. Registration fields plus numeric wardId and employeeCode |
| PATCH | /api/admin/users/:id/status | Admin. Boolean isActive |
| GET | /api/admin/workers | Admin. Worker and ward details with page and limit |

Lists start at page 1 with 20 records by default and a limit of 100. Worker creation and account status changes include an audit record in the same transaction.

## Start three terminals from the repository root

```bash
cd ai-service
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```bash
cd backend
npm run dev
```

```bash
cd frontend
npm run dev
```

Open [EcoRoute AI](http://localhost:5173), [development status](http://localhost:5173/system-status) or [Swagger](http://127.0.0.1:8000/docs). Use Retry after fixing a disconnected service.

## Verification

```bash
npm test --prefix backend
TEST_MYSQL=1 npm test --prefix backend
(cd ai-service && .venv/bin/python -m pytest -q)
npm run build --prefix frontend
curl -i http://localhost:5000/api/health
curl -i http://localhost:5000/api/health/database
curl -i http://localhost:5000/api/health/ai
curl -i http://127.0.0.1:8000/health
```

Health tests mock database outcomes. TEST_MYSQL=1 also runs Supertest against a randomly named disposable database on the configured MySQL server. Use a local test account with CREATE DATABASE and DROP privileges. Cleanup drops only the database created by that run. Use the live database probe to verify credentials. For production use NODE_ENV=production and npm start in backend. Serve frontend/dist with an SPA fallback to index.html. The development status route is excluded from the production build.

## Phase 3 routes and verification

Use `VITE_API_BASE_URL=http://localhost:5000/api` in frontend/.env and `FRONTEND_URL=http://localhost:5173` in backend/.env. Use localhost for both browser origins. The public pages are /, /login and /register. /403 handles role mismatches and unmatched URLs show 404. /system-status remains development-only.

App.jsx generates routes and sidebar links from the same role configuration. Each prefix opens its dashboard. All roles have dashboard and profile paths. Authentication comes from the server response. Profile saves update the in-memory user and changing a password signs the current browser out.

| Prefix | Additional working paths | Planned screens |
| --- | --- | --- |
| /citizen | nearby-bins | report-waste, complaints, recycling |
| /worker | Assignment and availability on dashboard | tasks, routes, evidence, history |
| /admin | users, workers, bins, vehicles | complaints, routes, ai-insights, hotspots, recycling, analytics, settings |

Read-only Express routes use the existing Bearer middleware.

| GET path | Access and data |
| --- | --- |
| /api/bins | Signed-in users. Inventory, coordinates, nullable fill percentage and demo flag |
| /api/worker/assignment | Worker. Own employee code, ward and availability |
| /api/admin/dashboard/summary | Admin. Account totals and inventory counts including demo subtotals |
| /api/admin/vehicles | Admin. Fleet, assigned worker name and demo flag |

OpenStreetMap supplies map tiles. The map fits stored bin coordinates without requesting device location. The table remains available without tiles. Worker listing supports page and limit. Use Users with role WORKER for name or email search. Lists have no total count, so an exact multiple of ten may lead to an empty next page.

### Manual checks

1. Initialize a local test database, seed it and create an administrator as above. Start the three services. Open /admin/users in a signed-out window and check the login redirect.
2. Register a citizen, try the same email again, then log in. Reload the dashboard, open Nearby bins and compare the ten demo markers with their table rows. Visit /admin/users and check for 403.
3. Edit the profile, clear the phone, change the password and log back in with the new password. Log out and reload.
4. Log in as administrator. Compare counts with MySQL, search and filter Users, inspect details, deactivate and reactivate a test citizen. Check the inventory tables. Create a worker with a unique code and a seeded ward.
5. Log in as the worker. Check ward and availability, verify admin access is denied and inspect planned task pages. Check Tab focus, Escape dismissal, sidebar collapse and mobile drawer. At narrow widths scroll tables within their cards.

### Optional Chrome test

Use a development machine with Google Chrome, free ports 5198 and 5098 and the MySQL test permissions described above. Start this separate Vite instance in one terminal.

```bash
VITE_API_BASE_URL=http://localhost:5098/api npm run dev --prefix frontend -- --port 5198
```

In another terminal run the browser scenario against an isolated database. Run the regular MySQL suite separately. The temporary dependency is only for browser testing.

```bash
qa_dir=$(mktemp -d)
npm install --prefix "$qa_dir" playwright-core
NODE_PATH="$qa_dir/node_modules" FRONTEND_URL=http://localhost:5198 PORT=5098 TEST_BROWSER=1 TEST_MYSQL=1 npm test --prefix backend
```
