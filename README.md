# EcoRoute AI

A software-only waste reporting, collection and recycling system. A photograph alone cannot tell a dispatcher whether another crew is already assigned, a bin is full or a pickup was completed. EcoRoute connects reports, human decisions, field evidence and municipal reporting in one workflow.

- **Citizens** register, submit a location and photo, follow the complaint timeline, find active bins and request recycling pickups.
- **Administrators** verify reports, review automated findings, assign work, manage bins and vehicles, plan routes, verify recycling weights and export reports.
- **Workers** see assigned tasks and routes, record manual readings, upload collection evidence and complete pickups.

[Setup](#local-setup) · [Run](#start-three-terminals-from-the-repository-root) · [Tests](#verification) · [Final report](docs/FINAL-REPORT.md) · [Roadmap](docs/ROADMAP.md)

![Administrator analytics in Chrome with a disposable test database](docs/images/analytics.png)

*Real browser capture of the test application. The selected operational filter exercises synthetic fixtures in a disposable database. It shows no municipal performance data.*

## System design

```mermaid
flowchart LR
  U[Citizen / Worker / Admin] --> R[React + Leaflet]
  R -->|REST and authenticated photos| E[Express]
  R -->|Map tiles| T[OpenStreetMap]
  E -->|Transactions| D[(MySQL)]
  E --> P[Private uploads]
  E -->|Internal bearer token| F[FastAPI]
  F --> M[Local YOLO11n and Random Forest]
  F --> A[pHash / DBSCAN / OR-Tools]
  F -. Optional driving distances .-> O[Authorized OSRM]
```

Express enforces ownership, roles, ward checks and state transitions. MySQL links accounts, refresh sessions, wards and assets to complaints, review records, readings, forecasts, tasks, evidence, route reservations, recycling requests and audit history. Analytics reads existing records during AI outages. See [architecture](docs/ARCHITECTURE.md) and [schema](docs/DATABASE.md).

| Capability | Method and limit |
|---|---|
| Waste detection and classification | YOLO11n detects bottles and cups. A reviewer verifies material. |
| Dumping review | Context and visual evidence trigger suspicion. Administrators decide. |
| Duplicate detection | 64-bit pHash within 8 bits, Haversine within 100 m and time within 24 hours by default. Viewpoint changes can defeat matching. |
| Virtual overflow | Random Forest forecasts 24 and 48 hours from recorded inputs. Training and evaluation use simulation. |
| Hotspots | Geographic DBSCAN describes recurring historical reports. |
| Explainable priority | Weighted factors are rescaled when information is missing. Overrides are audited. |
| Routing | OR-Tools enforces capacity and assignment constraints. Without authorized OSRM, distances are straight-line estimates. |
| Recycling | Municipal pickup scheduling, evidence and verified completed weight. No payments. |
| Analytics | UTC reporting windows, ward filters, source separation, CSV and printing. |

## Security and remaining work

Use HTTPS and secure cookies outside local development. Keep FastAPI private, restrict MySQL grants, and treat photos, model artifacts and backups as sensitive. Never commit local credentials. Review the [model license](ai-service/models/README.md) before distribution. Before operational use, survey sites, validate models on local observations, verify an authorized road network, review realistic scheduling and conduct independent security, load and accessibility checks.

## Repository layout

```text
.
├── AGENTS.md, README.md, .gitignore, package-lock.json
├── frontend/         package manifests, Vite config, index.html and .env.example
│   └── src/          api, assets, components, context, hooks, layouts, pages, routes, utils
├── backend/          package manifests, .env.example and Node test suites
│   ├── scripts/      migrations, administration, demo import and isolated test workflows
│   └── src/          config, controllers, middleware, repositories, routes, services, utils, validators
├── ai-service/       requirements.txt, .env.example and test_yolo_local.py
│   ├── app/          config, main, routers, schemas, security and services
│   ├── tests/        pytest suites
│   └── datasets/, models/, training/   local artifacts and model setup notes
├── database/         init.sql and migrations/001–010
└── docs/             architecture, data model, module references, images and final report
```

## Phase 12 setup and demonstration

For a fresh installation start with [Local setup](#local-setup), then initialize MySQL and the administrator below. The versioned sections are upgrade references. Existing Phase 11 installations need no new migration or runtime dependency. Back up the database before seeding. Restart Express and React after updating.

1. Generate a separate service secret using `openssl rand -hex 32`. Set the same `AI_SERVICE_TOKEN` in the backend and AI service only. Generate the JWT secret independently. Never put secrets in Vite variables.
2. Follow the [pinned YOLO download and checksum instructions](ai-service/models/README.md). Use only trusted local model artifacts. From the repository root, train the simulated overflow model once if missing.

```bash
(cd ai-service && .venv/bin/python -m app.services.prediction.dataset)
(cd ai-service && .venv/bin/python -m app.services.prediction.train)
```

3. **Optional demo** after migration, run `npm run db:seed --prefix backend`, then `(cd backend && node scripts/simulated-readings.js)`. Repeating the seed restores mapped reference points for the five demo wards and ten matching demo bins. IDs and history stay intact. The import adds 3,600 historical simulated readings. Select **Show demonstration bins only** in administrator Bins, **Simulated scenario** in Overflow and **Demonstration** in Analytics. Use demonstration mode in Routes with a demo depot. Demo previews cannot be published.
4. **Operational setup** requires genuine ward rows supplied by the operator in MySQL. Use unique ward codes, approved names and coordinates, with is_demo=0. In administrator Bins choose Create bin, enter a unique code, verified coordinates, ward, capacity and type. Keep unconfirmed sites inactive. Check the map before activation. A bin has its own source flag independent of the ward. Never use the operational form to create sample data. Citizens see active operational bins only. No device location or distance ranking is implied.
5. **Scheduling** uses 30 estimated service minutes plus a 15-minute buffer. Override PICKUP_DURATION_MINUTES and PICKUP_BUFFER_MINUTES in backend/.env and restart Express. See [scheduling semantics](docs/RECYCLING.md).
6. **Isolated workflow demonstrations** use the test commands below. These create disposable databases and isolated uploads for synthetic complaints, hotspot history, workers, fleet, depot, routes, recycling and analytics. They require a local test account with CREATE and DROP DATABASE privileges. No synthetic accounts or performance rows are seeded into the working database.

```bash
# Run from the root with FastAPI available and both models prepared.
# For the live image workflow supply your own local ai-service/garbage.png.
TEST_MYSQL=1 TEST_DUPLICATE_FLOW=1 TEST_VISION=1 TEST_DUPLICATES=1 npm test --prefix backend
for suite in OVERFLOW HOTSPOTS ROUTES RECYCLING ANALYTICS; do
  env TEST_MYSQL=1 "TEST_${suite}=1" npm test --prefix backend || break
done
TEST_MYSQL=1 TEST_ANALYTICS=1 TEST_BENCHMARK=1 npm test --prefix backend
```

For the browser matrix use the [Chrome setup](#optional-chrome-test) and repeat its last command once per suite flag. To inspect accessibility, add axe-core to the temporary QA directory and set TEST_AXE=1. The output lists findings separately from test assertions.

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

Tested with Node 24.11.0, npm 11.6.1 and Python 3.12.16. Install MySQL and its command-line client for the database check. Run these commands once from the repository root. Keep existing local configuration if present.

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

The final local matrix recorded **192 passing executions, 0 failures and 27 conditional skips** across 14 Node configurations and pytest. Shared cases repeat. There were 46 distinct passing Node labels and 24 Python tests. Chrome, the production build and whitespace checks were exercised. See the [test breakdown, benchmarks, defects and manual acceptance guide](docs/FINAL-REPORT.md#regression-matrix).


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
| /api/bins | Administrators receive inventory including demo rows. Other authenticated roles receive active operational bins only |
| /api/worker/assignment | Worker. Own employee code, ward and availability |
| /api/admin/dashboard/summary | Admin. Account totals and inventory counts including demo subtotals |
| /api/admin/vehicles | Admin. Fleet, assigned worker name and demo flag |

OpenStreetMap supplies map tiles. The map fits stored bin coordinates without requesting device location. The table remains available without tiles. Worker listing supports page and limit. Use Users with role WORKER for name or email search. Lists have no total count, so an exact multiple of ten may lead to an empty next page.

### Manual checks

1. Initialize a local test database, seed it and create an administrator as above. Start the three services. Open /admin/users in a signed-out window and check the login redirect.
2. Register a citizen, try the same email again, then log in. Reload the dashboard, open Nearby bins and check the empty state or compare active operational markers with their rows. Visit /admin/users and check for 403.
3. Edit the profile, clear the phone, change the password and log back in with the new password. Log out and reload.
4. Log in as administrator. Compare counts with MySQL, search and filter Users, inspect details, deactivate and reactivate a test citizen. Check the inventory tables. Create a worker with a unique code and a seeded ward.
5. Log in as the worker. Check ward and availability, verify admin access is denied and inspect assigned tasks. Check Tab focus, Escape dismissal, sidebar collapse and mobile drawer. At narrow widths scroll tables within their cards.

## Phase 4 reporting and collection

Phase 4 connects citizen reports, administrative review, virtual bins and worker collections. Install backend dependencies with `npm ci --prefix backend` and run `npm run db:migrate --prefix backend` before starting the services. Existing installations keep their database and accounts. Migration 002 is described in [DATABASE.md](docs/DATABASE.md). No additional frontend packages or AI setup are required.

### Status and permissions

- A citizen creates an OPEN complaint. An administrator can verify it (VERIFIED) or reject it (REJECTED) with a public reason. The original manual edit form supports OPEN and VERIFIED reports and requires a reason. Phase 8 supports all active primary reports, with LOW, MEDIUM, HIGH and CRITICAL levels and legacy URGENT support. At assignment the complaint's existing priority wins, followed by the administrator's selection, then MEDIUM by default.
- An administrator selects exactly one VERIFIED complaint or ACTIVE operational bin and one active WORKER account with an AVAILABLE profile in that ward. The worker ID is the profile ID. Schedule a future UTC instant. The form converts local time to UTC. Workers may have several stops. A target can have one active task. Bin editing is locked during collection.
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
- Bin fields are code, name, wardId, latitude, longitude, capacity in kg, type (WET, DRY, MIXED, RECYCLABLE or HAZARDOUS), status (ACTIVE, INACTIVE or MAINTENANCE) and optional fill (0–100 or null). Manually entered values are labeled MANUAL. Existing demo flags are preserved. Historical demo bin assignments are labeled in task counts and excluded from collected weight totals.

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
