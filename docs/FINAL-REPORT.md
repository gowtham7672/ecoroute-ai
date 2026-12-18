# EcoRoute AI · Phase 12 final integration report

Local verification on 18 December 2026. The application is suitable for a supervised local demonstration. Municipal deployment, field accuracy and production capacity remain unverified. No deployment or Git publication was performed.

## Delivery status

| Phase | Implemented and exercised locally | Qualification |
|---|---|---|
| 1 | React shell, public overview, service health | Development environment |
| 2 | MySQL migrations, authentication, refresh, authorization | Local MySQL 8.0.43 |
| 3 | Registration, profiles, dashboards, worker and user administration | Settings remains the existing placeholder |
| 4 | Complaint, private uploads, verification, tasks, evidence and collection completion | Synthetic reports in disposable databases |
| 5 | CPU object detection, saved detections and administrator review | Material classification requires verification |
| 6 | pHash, distance and time checks, confirm, dismiss and retry | Similarity cannot establish identity |
| 7 | Manual readings and virtual overflow prediction | Simulated training and evaluation |
| 8 | Historical DBSCAN patterns and explainable priority | No future hotspot claim |
| 9 | Fleet, depots, constrained planning, publication and worker progress | Live road network unverified |
| 10 | Recycling requests, approval, dispatch, evidence, completion and verified weights | Estimated scheduling windows |
| 11 | UTC analytics, filters, CSV and print layout | Fixture-based verification |
| 12 | Bin correction, isolation, scheduling, security, performance, accessibility and setup checks | Local hardening complete with the open checks below |

The nine intelligence and operations capabilities are container detection with human material review, suspected dumping review, duplicate matching, virtual overflow, hotspots, explainable priority, collection routing, recycling and municipal analytics.

## Geographic correction and data safety

Before writing, a private development dump was saved outside Git under ~/.local/share/ecoroute-backups/pre-phase12-1797604538204.sql. No schema migration was needed. The development schema has 10 applied migrations, 32 tables including migration history, 63 foreign keys and 130 distinct table/index pairs. Fresh disposable databases ran migrations twice and repeated the seed.

The previous generator applied offsets to a grid across Hyderabad. I read five local extracts from the OpenStreetMap map API. I selected nodes on mapped residential or tertiary roads, excluding ways tagged with access restrictions, motor_vehicle, bridge or tunnel in the selection. These are illustrative road reference points, not surveyed kerb locations. Actual stopping safety, vehicle clearance, permissions, water boundaries and installation status have not been independently surveyed. Do not use these points for real dispatch. Map data © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).

| Demo bin | Before (latitude, longitude) | After (latitude, longitude) | OSM node and road |
|---|---|---|---|
| DEMO-1-1 | 17.391, 78.457 | 17.3898072, 78.4596524 | [1309549705](https://www.openstreetmap.org/node/1309549705) · [way 28110561](https://www.openstreetmap.org/way/28110561) |
| DEMO-1-2 | 17.392, 78.459 | 17.3892643, 78.4570554 | [3612563280](https://www.openstreetmap.org/node/3612563280) · [way 59274985](https://www.openstreetmap.org/way/59274985) |
| DEMO-2-1 | 17.401, 78.462 | 17.3932289, 78.4494725 | [308532087](https://www.openstreetmap.org/node/308532087) · [way 314389734](https://www.openstreetmap.org/way/314389734) |
| DEMO-2-2 | 17.402, 78.464 | 17.3954624, 78.4466785 | [3670020751](https://www.openstreetmap.org/node/3670020751) · [way 355687964](https://www.openstreetmap.org/way/355687964) |
| DEMO-3-1 | 17.411, 78.467 | 17.4025097, 78.4437757 | [1324036184](https://www.openstreetmap.org/node/1324036184) · [way 117549283](https://www.openstreetmap.org/way/117549283) |
| DEMO-3-2 | 17.412, 78.469 | 17.4039133, 78.4443304 | [1324039488](https://www.openstreetmap.org/node/1324039488) · [way 117549428](https://www.openstreetmap.org/way/117549428) |
| DEMO-4-1 | 17.421, 78.472 | 17.4137664, 78.4418801 | [3612575497](https://www.openstreetmap.org/node/3612575497) · [way 59586035](https://www.openstreetmap.org/way/59586035) |
| DEMO-4-2 | 17.422, 78.474 | 17.4143732, 78.4442918 | [1324191685](https://www.openstreetmap.org/node/1324191685) · [way 75242632](https://www.openstreetmap.org/way/75242632) |
| DEMO-5-1 | 17.431, 78.477 | 17.428868, 78.4428822 | [1312215857](https://www.openstreetmap.org/node/1312215857) · [way 116396536](https://www.openstreetmap.org/way/116396536) |
| DEMO-5-2 | 17.432, 78.479 | 17.4267413, 78.443993 | [3598255840](https://www.openstreetmap.org/node/3598255840) · [way 354039259](https://www.openstreetmap.org/way/354039259) |

The existing local database received only the coordinate correction transaction, twice. Matching requires the seed bin code, expected ward code and demo flags on both. The five demo ward anchors use their first road point. The update skips matching coordinates and never recreates bins. IDs 1–10, 3,602 readings and 20 forecasts remained after both passes. Historical route snapshots retain their original geometry. Operational coordinates were protected in a collision regression. Repeat seeding restores these demo coordinates, including manually moved matching seed records.

### Inventory and demo workflow

- The citizen API previously exposed all ten demo bins. GET /api/bins now restricts non-administrators to ACTIVE, non-demo assets. The citizen map also filters its input and provides a useful empty state. Browser tests verified zero markers with demo inventory, then one after registering a disposable operational bin and refreshing.
- Administrator inventory defaults to municipal bins. A labelled toggle opens the demo inventory. The old assignment dropdown and direct assignment API both permitted demo bins. The UI now removes these targets and the server checks the locked bin before inserting a task. Worker readings exclude demo bins and direct worker writes are blocked. Historical tasks remain traceable.
- Operational routing checks the asset mode and qualifying manual observations. Demo plans cannot be assigned. Priority uses operational manual inputs. Analytics chooses the inventory flag and compatible reading source. Complaints, workers and recycling inherit the ward classification for analytics. Use real wards for real activity. Never treat a demo ward as a way to sandbox arbitrary live submissions.
- The optional seed provides five wards, ten bins and three vehicles. The optional historical importer uses 3,600 keyed readings. Demonstration depot, complaint, hotspot, route, pickup and collection scenarios run in isolated integration fixtures. This avoids inventing production citizen accounts. The [README](../README.md) includes the commands.

## Scheduling and concurrency

Same-minute checks missed overlapping jobs. The worker profile is locked before indexed locking reads of ASSIGNED and IN_PROGRESS pickups. For a recycling assignment, ordinary tasks are checked too. Ordinary assignments also check recycling reservations. A common UTC second is used for checking and persistence. The global estimated slot is PICKUP_DURATION_MINUTES (30) plus PICKUP_BUFFER_MINUTES (15). Existing records are unchanged. An active job at 10:00 blocks a second pickup up to 10:44:59 and allows 10:45. A race between two different pickups returned one 200 and one 409. Tests covered both orderings, the buffer, exact boundary, repeated completion and ordinary task conflicts.

This is a spacing rule. Ordinary stops can share a route start. No drive time, actual service duration, shifts or overruns are inferred. See [recycling API](RECYCLING.md).

## AI and route evidence

- **YOLO11n COCO** ran on CPU through authenticated FastAPI against local garbage.png at image size 896. HTTP 200 returned five bottle boxes with confidences 0.85264, 0.53550, 0.47972, 0.40405 and 0.35943. The first box was approximately (406.05, 151.49) to (523.97, 311.02) pixels. No battery labels appeared. A separate Express upload test stored five detections across the original and resized submissions after image processing. It checked positive box dimensions, confidence bounds and null material. Only bottles and cups are supported. Cans can be missed or mistaken for bottles. These findings do not establish waste composition, dumping, weight or general accuracy. The administrator can review evidence independently.
- **Duplicate review** produced a Hamming distance of zero for the live resize check. Tests also exercised identical, unrelated and rotated images, multiple photos, geographic and temporal cutoffs, retry, confirmation, dismissal and audit history. Defaults require all three limits of 8 bits, 100 m and 24 hours. Different angles, cropping, transformations and similar backgrounds can cause errors. Linked reports remain available for tracking.
- **Overflow** used the local Random Forest. Separate regeneration and training in a temporary directory yielded byte-identical dataset and model files. The split used 16,800 training samples ending before 2025-03-19 UTC and held-out simulated bins from that date. Actual live forecasts covered both horizons. Tests checked stale forecasts, minimum readings, collection resets and unavailable artifacts. The figures below describe simulated observations only.
- **Hotspots** use geographic DBSCAN with minimum membership, noise handling, duplicate and eligibility exclusions. Tests included separated points and antimeridian behavior. Clusters summarize past activity. Priority weights are quantity 25, overflow 30, frequency 15, location 20 and wait 10. Available weights are rescaled. No factors gives an unavailable score. Override and history checks used synthetic complaints.
- **Routes** ran OR-Tools for single and multiple vehicles, priority, capacity and infeasible demand. Checks covered unassigned stops, conflict prevention, claims, stale drafts, publication, existing task reuse, cancellation and worker completion. Comparable fixtures gave 15% reduction on 10 km versus 8.5 km estimated distance. The separate simulated road comparison gave 20% on 5 km versus 4 km. Ineligible baselines were excluded. OSRM_BASE_URL was unset. Matrix, geometry and failure behavior were tested with fixtures only. No public router received pickup data. Haversine results describe estimated straight lines and never measure driven distance, fuel or emissions.

| Horizon | Held-out samples | MAE (percentage points) | RMSE (percentage points) | R² |
|---|---:|---:|---:|---:|
| 24 h | 680 | 4.223 | 5.894 | 0.9467 |
| 48 h | 640 | 4.713 | 7.359 | 0.8703 |

## Security and failure handling

The protected Express boundary now loads the active account once per request. Administrator and other role checks remain in place. Reviewed HS256 expiry and algorithm checks, bcrypt cost 12 and 72-byte input bounds, refresh rotation and digest storage, password revocation, exact origin checks on auth writes, credentialed CORS and Strict HttpOnly cookies. HTTPS and Secure cookies are required in production. The in-memory limiter is process-local.

Tests exercised invalid and expired JWTs, concurrent refresh reuse, logout, cross-origin refresh rejection, role, ward and ownership restrictions, private photos, invalid image content and size, path traversal rejection, parameterized filters, audit history, CSV formula escaping and private FastAPI bearer checks. Invalid uploads and rollback left no orphan test files. Forced login throttling returned 429. A separate local process test registered a disposable citizen, terminated Express, launched a fresh process against the same database and signed in. A stalled AI fixture with an 80 ms timeout and a refused database port each returned 503 on the corresponding health probe. Complaint intake, retry, recycling and persisted analytics were exercised with AI unavailable. Missing YOLO weights produced an unavailable response in tests.

Both npm audits returned zero known advisories. pip check found no broken requirements. An isolated pip-audit run against the 66 installed Python package versions reported no known vulnerabilities among matched packages. The CPU-specific torch and torchvision builds could not be matched by this scanner. This is a dependency snapshot and code review, not an independent penetration test.

A filename review and pattern scan of 351 reachable Git blobs across 12 pre-change commits found no matches for the checked local secret literals, private keys, common provider tokens or long environment assignments. Pattern checks cannot exclude every secret. No credential values are reproduced. Ignore rules now cover additional backups, Conda environments and test artifacts. Migrations and configuration examples stay tracked. Keep dumps and uploads outside public directories.

## Performance and limits

The duplicate scanner fetches 200 candidates per cursor batch. Hotspot input is capped at 2,000, plans at 60 stops and six vehicles, and analytics queries at 5,000 returned rows. The MySQL pool has ten connections with a four-second connection timeout. EXPLAIN selected range access on pickup_schedule and worker_schedule. Analytics tests checked date-window plans. Recycling screens now request 20 rows at a time with validated paging. Omitting pagination retains the existing API behavior. Fleet and full map inventory reads still need larger-scale evaluation.

Local Node 24.11.0 and MySQL 8.0.43 ran 60 authenticated Supertest GET requests to /api/admin/analytics/overview at concurrency four after fixture setup. Each response was checked for five independent complaints. The disposable database held eight complaint rows, 12 bins, two collection tasks, two recycling listings and five plans. During concurrent regression activity, median elapsed time was 126.8 ms, p95 208.1 ms and maximum 218.2 ms, with zero errors. This includes application and local database time, not remote network latency. Rerun with TEST_BENCHMARK=1 and TEST_MYSQL=1 TEST_ANALYTICS=1. Hardware load affects these small-sample measurements.

## Browser, layout and accessibility

Chrome exercised citizen registration, login, profile and password changes, photo submission and tracking, map refresh, recycling submission and editing. Administrator flows exercised worker management, inventory, complaint and AI review, duplicate confirmation, assignment, forecasts, hotspots, priority overrides, routes, recycling and exports. Workers exercised readings, evidence, completion, routes and recycling pickups. API checks additionally covered duplicate dismissal, competing updates and rejected actions. Browser photos and some AI responses use fixtures. Live image processing was tested separately.

Checked horizontal document overflow at **320, 375, 768, 1024 and 1366 px**. An additional disposable database sweep covered 31 role pages including dashboards, profiles and empty lists, plus separate public home, login, registration and forbidden pages. Checked loaded details, charts, tables and maps during workflow tests. The scan used axe-core WCAG 2 A, AA and 2.1 AA tags on sampled states. Keyboard exercises included tab order, Enter activation, chart tables and Escape dismissal. The stylesheet has a visible focus indicator.

During development a browser assertion still expected demo rows in the default inventory. The revised workflow explicitly opens the demo view and confirms dispatch controls are absent. A 320 px recycling overflow required grid sizing and chart containment. An unnamed map pin gained a title, checkbox sizing was corrected, and the home-page text and risk badges gained stronger contrast. Targeted rescans found no violations on those states. The extra sweep initially stopped on an incomplete temporary worker fixture. Supplying the required availability status allowed worker and citizen scans to finish. No claim of full WCAG compliance is made. Screen readers, mobile devices, zoom, map keyboard interaction and all dynamic state combinations still need human review.

## Regression matrix

One completed run per configuration is counted. Shared Node tests run more than once. The browser entries count the whole Node configuration including its workflow test, not ten independent browser journeys. Skips are conditional gates for integrations disabled in that configuration. Earlier debugging attempts and targeted reruns are excluded from the totals.

| Configuration | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Node defaults | 9 | 0 | 3 |
| MySQL and lifecycle | 25 | 0 | 2 |
| Live vision and duplicate flow | 12 | 0 | 0 |
| Overflow | 10 | 0 | 2 |
| Hotspots and priority | 10 | 0 | 2 |
| Routing | 10 | 0 | 2 |
| Recycling | 16 | 0 | 2 |
| Analytics and benchmark | 16 | 0 | 2 |
| Six Chrome configurations | 60 | 0 | 12 |
| Python pytest | 24 | 0 | 0 |
| **Total** | **192** | **0** | **27** |

The 168 successful Node executions represent 46 distinct passing test labels. Some labels wrap multiple scenarios and are reused by different configurations. Python contributed 24 separate test functions. Production frontend build and Git whitespace checks are separate from this table. The initial inventory and mobile checks failed before correction and passed on rerun.

## Setup, files and service health

The [root README](../README.md) lists the source tree, environment setup, MySQL initialization, administrator bootstrap, pinned model instructions and regression commands. React is in frontend/src, Express and MySQL services in backend/src, disposable QA in backend/scripts and backend/*.test.js, Python code in ai-service/app and ai-service/tests, SQL in database and the technical references in docs.

Verified both package locks with offline npm ci in isolated copies using --ignore-scripts. The actual build and tests used the existing Node installations. Verified Python 3.12.16 packages in the existing environment, fresh migrations, admin initialization in test databases, seeded fixtures and isolated model training. A clean OS install, fresh CPU wheel installation, external download of weights and production hosting were not attempted. No new runtime dependencies are required. The source image garbage.png is intentionally ignored and must be supplied for the live image integration check on a new checkout.

Local probes returned 200 for Express /api/health, /api/health/database and /api/health/ai, FastAPI /health and /api/v1/vision/health, and the React /admin/analytics shell. Anonymous bin access returned 401. Role checks were tested separately.

### Starting this checkout

Use separate terminals and avoid starting duplicate processes. These paths use the already configured local environment. On a new machine substitute the virtual environment from the README.

```bash
cd ~/Projects/ecoroute-ai/ai-service
~/anaconda3/envs/ecoroute-ai/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```bash
cd ~/Projects/ecoroute-ai
npm run db:migrate --prefix backend
npm run dev --prefix backend
```

```bash
cd ~/Projects/ecoroute-ai
npm run dev --prefix frontend
```

Existing Phase 11 installations need no environment edits for the default pickup interval. Keep server secrets private and matching between the two services. Only configure OSRM_BASE_URL for a trusted authorized driving service. No operational inventory is required for a demo.

### Manual acceptance

Use a separate development database, upload directory and synthetic photos for write tests. Never populate a real ward just to test charts.

1. Open http://localhost:5173. Sign in as administrator, inspect Bins in both modes and compare the demo points with the OSM links. Check that demo rows offer no assignment action. In the isolated instance register an active test bin and a same-ward available worker.
2. Register a test citizen. Check the map, update the profile and submit a geolocated complaint with a still photo. Refresh the detail page. Repeat with a resized copy within 100 m and 24 hours. Use another pair for dismissal.
3. Review the photo and duplicate pairs as administrator. Verify the primary complaint and assign it once. As the worker start collection, submit before and after evidence and complete with a positive weight. Check citizen tracking after reload.
4. Record manual bin readings as the worker. In administrator Overflow select Simulated scenario and forecast the seeded readings. Verify both horizons and the simulation warning. Check historical hotspots and priority explanations using the isolated scenarios.
5. Configure a demo depot, preview a route and verify publishing is blocked. In disposable operational fixtures publish a feasible route, finish its stops and confirm reservation release. Inspect distance source labels.
6. Submit two recycling listings. Approve and assign the first. Try the same worker 44 minutes later and then exactly 45 minutes later. Complete collection with evidence and verify the weight as administrator.
7. Open administrator Analytics. Switch source, ward and time window, inspect chart tables and CSV contents, and check print preview. Stop only the test FastAPI process, refresh persisted analytics, verify ordinary intake and restart FastAPI before retrying failed assessments.
8. Before deployment review real road and kerb access, ward definitions, waste detection on labelled local photos, prospective overflow error, driver travel times, backup restoration, TLS, distributed throttling, privacy retention, independent security assessment, assistive technology and sustained load.
