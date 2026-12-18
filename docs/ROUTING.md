# Phase 9 · Collection routing

## Setup

Use the existing Phase 8 MySQL database after backup and activate its Python environment. Run from the repository root.

```bash
python -m pip install ortools==9.15.6755
npm run db:migrate --prefix backend
```

Optional ai-service/.env settings follow. The defaults work with OSRM disabled. Retain the matching internal tokens and the existing backend AI_SERVICE_URL.

```dotenv
OSRM_BASE_URL=
OSRM_TIMEOUT=2
ROUTE_SOLVER_SECONDS=2
```

Set OSRM_BASE_URL to a trusted OSRM origin, for example http://127.0.0.1:5001 for a separately provisioned local driving server. Leave it empty for offline planning. Avoid public demo endpoints with private locations. Use only a provider that permits these requests. One process spaces request starts by at least one second, skips busy requests and makes at most one table request plus one geometry request per used vehicle. There are no automatic retries. Timeout is in seconds per HTTP operation, at most 5. Responses are limited to 2 MB each. With high configured timeouts allow enough time for the whole run in backend AI_SERVICE_TIMEOUT_MS.

Restart FastAPI, Express and React per README. No demo depot, worker or municipal record is created automatically.

## Planning and review

1. In /admin/routes select Operational or Demonstration. A demonstration uses demo vehicles, depots and active demo bins only. It cannot be assigned or published. Use synthetic names and locations in a disposable database for manual tests.
2. Expand Manage depots and Manage vehicles to create or edit records. Select a worker from the correct ward. Mark vehicles available and active. Unavailable, reserved and inactive vehicles cannot be selected. Demo vehicles need no worker.
3. Choose start and end depots, service minutes per stop, up to six vehicles and 60 stops. The depots may be identical. Verify all estimates. Missing demands require positive kg and a note. Enter documented estimates in /admin/priorities for reusable complaint weights.
4. Generate the draft and review numbered stops, total demand, travel estimates, unassigned stops and baseline. The critical warning counts eligible critical or urgent stops left outside the selection. Only selected stops go to the solver.
5. Assign reserves workers, vehicles and targets. Publish dispatches immediately for the current UTC date. Both steps recheck eligibility and saved inputs. Cancel stale assignments and generate a fresh draft. Drafts do not reserve resources. A failed solver request returns 503 without changing existing assignments or blocking ordinary complaint management.
6. A worker opens /worker/routes and follows the numbered list. Use Task and evidence to start a task, upload before and after photos and record actual weight. Return to the route and refresh progress. Stop order is guidance. Completion follows the existing evidence rules. Try a second worker to verify isolation.
7. Cancellation is available before progress starts. It releases reservations and leaves collection tasks intact for replanning. Once in progress the route must be completed. Fleet reservations remain until the entire run finishes or is cancelled.

## Eligibility and weights

Operational reports must be verified or have active assigned or in-progress tasks. Confirmed secondary complaints, unverified or closed reports, inactive bins and reserved targets are excluded. Existing tasks remain with their worker. High priority alone cannot bypass verification. The effective priority and numeric Phase 8 score influence penalties.

Operational bins qualify with an active task, at least 80% manual fill, or a current HIGH or CRITICAL Phase 7 manual-source prediction. Forecasts must match the latest reading, bin attributes and last collection. The model was trained on simulated data. Simulated predictions and demo bins are excluded from operational plans. After collection a bin needs a new qualifying observation or task.

Complaint demand comes from the stored estimate. Bin demand is an approximation using capacity in kg × current manual fill percentage / 100, rounded to grams. Fill volume may not reflect material density. Forecast fill determines urgency only. Unknown or zero demand needs a documented estimate. No image count becomes weight. A planning note applies to that run only.

## Optimization and comparison

OR-Tools solves a single-trip capacitated vehicle routing problem with shared start and end depots, integer metres and integer grams. The solver minimizes travel plus penalties for dropped stops. Each stop can be served once by a compatible vehicle. Operational compatibility requires a matching ward and any existing task owner. The capacity constraint is hard. Service minutes affect duration. There are no shifts, time windows, traffic forecasts, reloads or guaranteed global optima.

Drop costs in objective units equal 10 billion × level multiplier plus 10 million × score when available. Multipliers are LOW 1, MEDIUM 2, HIGH 5 and CRITICAL or legacy URGENT 400. These costs prioritize coverage under scarcity. Within the served set the objective favors shorter travel. Every omitted selection has a reason, including no eligible vehicle, oversized demand, unreachable road connection, capacity or priority tradeoff, or no solution. A time-limited search cannot prove all omissions unavoidable.

The deterministic baseline appends stops in request order to the first compatible vehicle with remaining capacity and reachable legs, including the return leg. It seeds OR-Tools. Empty vehicles travel zero. The same directed matrix, demands, depots, workers and fleet apply to both plans. Savings equal baseline minus optimized metres only when both serve the same nonempty set. Otherwise comparison is null. Fleet duration sums travel and service across vehicles, so it is not wall-clock completion time.

OSRM Table supplies directed distances and durations. Null road arcs are forbidden. OSRM Route supplies geometry after optimization. A failed geometry request retains road metrics and draws a dashed estimated line. An unavailable or malformed table uses Haversine distances with Earth radius 6,371 km and a nominal 30 km/h for estimated travel. Straight lines cannot establish road access. No fuel, emissions or accuracy estimates are derived.

## API

Administrator JWT required under /api/admin/routes. Successful Express responses use the standard data envelope.

| Method and suffix | Contract |
|---|---|
| GET /?demo=false | Eligible candidates, fleet, available workers, depots and saved run IDs |
| POST /vehicles or PUT /vehicles/:id | name, registration, type, capacity in kg, workerId or null, status AVAILABLE / UNAVAILABLE / MAINTENANCE, active and demo booleans |
| POST /depots or PUT /depots/:id | name, address, latitude, longitude, active and demo booleans |
| POST /optimize | demo, startId, endId, vehicles (ID array), serviceMinutes (0–120), stops (objects with key such as C12 or B3 and optional paired kg and note). Returns draft ID |
| GET /:id | Saved parameters, status and full result |
| PATCH /:id/assign, /:id/publish or /:id/cancel | Empty JSON object. Conflicts return 409 |

GET /api/worker/routes uses a worker JWT and returns only that worker's recent non-cancelled routes. Existing /api/worker/tasks/:id endpoints own start, evidence and completion.

Internal FastAPI Bearer endpoints are GET /api/v1/routes/health and POST /api/v1/routes/optimize. Swagger documents start and end points, vehicle id and capacity, stop key, coordinates, kg, priority, score and allowed vehicle IDs. Optional seconds is bounded from 1 to 10. Results include solver time, source, routes, geometry source, ordered keys, utilization, assigned kg, metres, durationSeconds, baselineMetres, savedMetres and unassigned reasons. Geometry uses latitude then longitude.

## Verification

With FastAPI running, use the README disposable MySQL and Chrome setup and run the following from the repository root.

```bash
(cd ai-service && python -m pytest -qs tests/test_routes.py)
TEST_MYSQL=1 TEST_ROUTES=1 npm test --prefix backend
npm run build --prefix frontend
```

Browser testing adds TEST_BROWSER=1 and TEST_ROUTES=1 to the README isolated Chrome environment. Fixtures simulate municipal data inside an automatically removed test database. The HTTP tests exercise failure and controlled OSRM responses. A deployment using roads still needs a live check against its authorized OSRM instance.
