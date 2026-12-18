# EcoRoute AI

AI-powered smart waste management and municipal intelligence platform

Phase 1 provides a public roadmap, responsive UI components, a dashboard shell and real development health checks. Phase 2 adds MySQL tables, authentication, role checks, administration APIs and React session infrastructure. Phase 3 adds account screens, role dashboards, user and worker management, and read-only municipal inventory. Phase 4 adds reporting, review, task assignment, private evidence and virtual bin management. Phase 5 adds waste detection and administrator review. Phase 6 adds duplicate complaint review. Phase 7 adds bin fill forecasting. Phase 8 adds historical hotspots and explainable priority. Phase 9 adds fleet management and capacity-constrained routing. Phase 10 adds private municipal recycling pickups and verified weight tracking. Phase 11 adds administrator reporting, filtered CSV downloads and print layouts. No hardware is required.

[Architecture](docs/ARCHITECTURE.md) · [12-phase roadmap](docs/ROADMAP.md)

## Phase 11 municipal analytics

Back up MySQL and run `npm run db:migrate --prefix backend` on a Phase 10 checkout. Restart Express and React. No new settings or packages are required. Sign in as an administrator and open /admin/analytics. See [reporting definitions, filters, API and limitations](docs/ANALYTICS.md). The default is operational data for 30 UTC calendar days. For seeded wards switch to Demonstration.

Run `TEST_MYSQL=1 TEST_ANALYTICS=1 npm test --prefix backend` for isolated database checks. Add TEST_ANALYTICS=1 to the Chrome command below for responsive analytics and export checks.

## Phase 10 recycling marketplace

Back up MySQL and run `npm run db:migrate --prefix backend` from the Phase 9 checkout. Restart Express and React. No new packages, model, credentials or payment services are needed. Open /citizen/recycling, /admin/recycling or /worker/recycling. See [recycling permissions, lifecycle, API and verification](docs/RECYCLING.md).

Use `TEST_MYSQL=1 TEST_RECYCLING=1 npm test --prefix backend` to test with isolated uploads, a disposable database and an unavailable AI fixture. For the full Chrome workflow, add TEST_RECYCLING=1 to the isolated browser command below.

## Phase 9 collection routes

See [routing setup, API, solver rules and tests](docs/ROUTING.md). On Phase 8, back up MySQL, activate the existing Python environment and run the following from the root.

```bash
python -m pip install ortools==9.15.6755
npm run db:migrate --prefix backend
```

Restart all three services. The optional OSRM settings are in ai-service/.env.example. Default distances are straight-line estimates. Open /admin/routes for vehicles, depots, drafts and dispatch or /worker/routes for assigned stops. Run `TEST_MYSQL=1 TEST_ROUTES=1 npm test --prefix backend` with FastAPI running. Add TEST_ROUTES=1 to the isolated browser command below for the dispatch workflow.

## Phase 8 hotspots and priority

See [algorithms, API, limitations and manual checks](docs/INTELLIGENCE.md). On Phase 7, back up MySQL, run `npm run db:migrate --prefix backend` and restart all three services. No package installation, model training or demo import is needed. The optional settings in backend/.env.example have working defaults. Open /admin/hotspots and /admin/priorities. With FastAPI running, use `TEST_MYSQL=1 TEST_HOTSPOTS=1 npm test --prefix backend` for the isolated live workflow. Add TEST_HOTSPOTS=1 to the Chrome command below for both new pages.

## Phase 7 bin overflow prediction

See [forecast setup, API, measured metrics and tests](docs/OVERFLOW.md). The model is trained and evaluated on simulated data only. Forecasts assume no collection for 24 or 48 hours after the latest observation.

On an existing Phase 6 installation, activate the AI environment and run these commands from the root after backing up MySQL.

```bash
python -m pip install -r ai-service/requirements.txt
npm run db:migrate --prefix backend
(cd ai-service && python -m app.services.prediction.dataset)
(cd ai-service && python -m app.services.prediction.train)
(cd backend && node scripts/simulated-readings.js)
```

The last command is optional and requires the seeded demo bins. Restart the three services as below. Use /admin/overflow for forecasts and /worker/readings for observation entry. Manual observations stay separate from the simulated scenario.

## Phase 6 duplicate complaints

See [setup, API, recovery and manual tests](docs/DUPLICATES.md). On an existing Phase 5 installation, back up MySQL and private uploads. Activate the existing AI environment and run from the repository root.

```bash
python -m pip install ImageHash==4.3.2
npm run db:migrate --prefix backend
```

Start each command in a separate terminal from the root. Use the same AI environment for Uvicorn.

```bash
(cd ai-service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload)
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open /admin/duplicates and process active older reports under Needs a check. Defaults require all three conditions — at most 8 differing hash bits, 100 metres and 24 hours. Perceptual hashing cannot reliably match the same pile photographed from substantially different angles. Confirm only after visual review.

## Phase 5 waste detection

The YOLO11n COCO fallback detects bottles and cups only. Material and disposal status remain unknown.

Follow [AI vision setup](docs/AI-VISION.md) for migration 003, CPU dependencies, private service token, model download, review APIs and limitations. Complaint details show analysis and administrators can review or retry from /admin/ai-insights via complaint links.

## Stack

- frontend uses React 19 with JavaScript, Vite 7, Tailwind CSS 4 via its Vite plugin, React Router, Axios, Lucide, Inter, React Hot Toast, Recharts and React Leaflet.
- backend uses Node.js ES modules, Express 5, mysql2, Zod, Axios, dotenv, CORS, Helmet, Morgan and nodemon.
- ai-service uses FastAPI, Uvicorn, Pydantic, pydantic-settings, python-dotenv, HTTPX, pytest, scikit-learn, NumPy, Pandas and Joblib.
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
ai-service/.venv/bin/python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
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

## Application routes and verification

Use `VITE_API_BASE_URL=http://localhost:5000/api` in frontend/.env and `FRONTEND_URL=http://localhost:5173` in backend/.env. Use localhost for both browser origins. The public pages are /, /login and /register. /403 handles role mismatches and unmatched URLs show 404. /system-status remains development-only.

App.jsx generates routes and sidebar links from the same role configuration. Each prefix opens its dashboard. All roles have dashboard and profile paths. Authentication comes from the server response. Profile saves update the in-memory user and changing a password signs the current browser out.

| Prefix | Additional working paths | Planned screens |
| --- | --- | --- |
| /citizen | nearby-bins, report-waste, complaints, complaints/:id, recycling | — |
| /worker | tasks, tasks/:id, evidence, history, readings, routes, recycling | — |
| /admin | users, workers, bins, vehicles, complaints, complaints/:id, tasks, tasks/:id, ai-insights, duplicates, overflow, routes, hotspots, priorities, recycling, analytics | settings |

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
5. Log in as the worker. Check ward and availability, verify admin access is denied and inspect assigned tasks. Check Tab focus, Escape dismissal, sidebar collapse and mobile drawer. At narrow widths scroll tables within their cards.

## Phase 4 reporting and collection

Phase 4 connects citizen reports, administrative review, virtual bins and worker collections. Install backend dependencies with `npm ci --prefix backend` and run `npm run db:migrate --prefix backend` before starting the services. Existing installations keep their database and accounts. Migration 002 is described in [DATABASE.md](docs/DATABASE.md). No additional frontend packages or AI setup are required.

### Status and permissions

- A citizen creates an OPEN complaint. An administrator can verify it (VERIFIED) or reject it (REJECTED) with a public reason. The original manual edit form supports OPEN and VERIFIED reports and requires a reason. Phase 8 supports all active primary reports, with LOW, MEDIUM, HIGH and CRITICAL levels and legacy URGENT support. At assignment the complaint's existing priority wins, followed by the administrator's selection, then MEDIUM by default.
- An administrator selects exactly one VERIFIED complaint or ACTIVE bin and one active WORKER account with an AVAILABLE profile in that ward. The worker ID is the profile ID. Schedule a future UTC instant. The form converts local time to UTC. Workers may have several stops. A target can have one active task. Bin editing is locked during collection.
- Task states are ASSIGNED → IN_PROGRESS → COMPLETED. Linked reports progress through ASSIGNED → IN_PROGRESS → RESOLVED. Starting a task enables one BEFORE image followed by one AFTER image. Completion requires both and positive kilograms with up to three decimal places. Bin completion marks the bin emptied, records collection time and resets fill to 0 with source COLLECTION. This is an operational reset, not a sensor reading.
- Citizens see only their own reports, rejection reasons, collection times, weights and completed evidence. Administrators review all records. Workers see their tasks and linked reports. Citizens receive no worker contact data or collection notes. History responses omit internal notes.

### Express API

All paths below use the /api prefix and a Bearer access token. Successful JSON uses the existing success and data fields. Lists return arrays in data. Photos return WebP bytes.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /complaints | Citizen multipart report |
| GET | /complaints/my | Citizen list |
| GET | /complaints/:id, /complaints/:id/history, /complaints/:id/images/:imageId | Scoped detail, timeline and image |
| GET | /admin/complaints, /admin/complaints/:id | Admin list and detail |
| PATCH | /admin/complaints/:id/verify, /reject or /priority under the same ID | Empty object, reason or both priority and reason respectively |
| GET | /admin/eligible-workers?wardId=1 | Eligible profile IDs for the selected ward |
| GET | /admin/tasks, /admin/tasks/:id | Municipal task list and detail |
| POST | /admin/tasks | workerId, scheduledAt (ISO UTC), complaintId or binId, optional priority |
| GET | /worker/tasks, /worker/tasks/:id, /worker/tasks/:id/history | Own list, detail and history |
| PATCH | /worker/tasks/:id/start, /worker/tasks/:id/complete | Empty object to start. Complete with collectedWasteKg and optional notes |
| POST | /worker/tasks/:id/evidence | Worker multipart evidence |
| GET | /tasks/:id/evidence/:imageId | Authorized evidence file |
| POST | /admin/bins | Add virtual bin |
| PATCH | /admin/bins/:id, /admin/bins/:id/status | Partial edit or status only |
| GET | /bins | Existing inventory extended with wardId, fillSource, lastCollectedAt and activeTask |
| GET | /operations/summary | Role-scoped counts and recent records or today's UTC schedule |

Complaint and task filters accept page (1–100000), limit (1–100, default 20), search, status, priority, wardId, date (YYYY-MM-DD UTC) and sort (asc or desc). Date refers to submission for reports and scheduled time for tasks. Task lists also accept evidence=true. Account pagination is unchanged.

Use multipart/form-data for the two upload endpoints. Let the browser set the boundary. All other writes use JSON.

- Complaint fields are title (1–120), description (1–2000), latitude (-90 to 90), longitude (-180 to 180), address (1–500), wardId, locationType (STREET, PUBLIC_SPACE, RESIDENTIAL, COMMERCIAL or OTHER) and one to three files under the repeated images key. The server derives ownership.
- Evidence fields are evidenceType (BEFORE or AFTER) and a single file under image.
- Bin fields are code, name, wardId, latitude, longitude, capacity in kg, type (WET, DRY, MIXED, RECYCLABLE or HAZARDOUS), status (ACTIVE, INACTIVE or MAINTENANCE) and optional fill (0–100 or null). Manually entered values are labeled MANUAL. Existing demo flags are preserved. Demo bin assignments are labeled in task counts and excluded from collected weight totals.

### Private photos

Backend environment defaults are UPLOAD_DIR=uploads and MAX_IMAGE_SIZE_MB=5 (integer 1–5). Paths are relative to the backend process working directory unless absolute. Use a private writable directory outside public assets. The default uploads directory is Git-ignored. Exclude custom locations from source control and back them up with MySQL. The server creates complaints and task-evidence subdirectories automatically.

Multer limits multipart uploads. Sharp validates decoded JPEG, PNG or WebP content (20 megapixels, 9000 pixels per side), rotates and re-encodes as WebP up to 2400 pixels per side without original metadata. Random filenames stay private. Express checks authorization before returning bytes. Files are removed on handled transaction failures. An abrupt process or disk failure can leave orphan files. Use persistent private object storage with reconciliation for production. Maps use external OpenStreetMap tiles and manual coordinates remain available. Geolocation requires permission and localhost or HTTPS.

### Manual workflow

1. Register a citizen. Open /citizen/report-waste, select a ward, enter the address, click the map or use coordinates and attach a photo. Submit and record the complaint number. Review /citizen/complaints/:id and check that a second citizen cannot open it.
2. Create an available worker in that ward through /admin/workers. In /admin/complaints find the number, open it, set a priority and verify. Assign a future collection. Check /admin/tasks/:id. Use a separate report to test rejection and its public reason.
3. Log in as the assigned worker. Open /worker/tasks/:id, start, upload before and after photos, record kilograms and complete. Check /worker/evidence and /worker/history. Verify another worker cannot open the task.
4. Revisit the citizen detail page. Check RESOLVED, the timeline, both photos and the role dashboards.
5. In /admin/bins add or edit a bin, specify manual fill and assign a collection from the bin or /admin/tasks. After completion verify the collection timestamp and reset through GET /api/bins.

The Chrome test below uses a separate temporary upload directory and disposable MySQL database. The MySQL rollback test also needs permission to create a trigger in that disposable database. Reassignment, cancellation, hard deletion, AI inference, scoring, forecasting, optimized routes and advanced analytics remain outside Phase 4.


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
