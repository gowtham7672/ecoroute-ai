# Application boundaries

    React / Vite (5173) ── HTTP /api ──► Express (5000)
                                           ├── mysql2 pool ──► MySQL (3306)
                                           └── Axios ──► FastAPI (8000)

React renders the public roadmap and provides reusable UI and dashboard layouts. The development status page checks each service independently. A disconnected dependency means the complete path through Express failed. If Express is down, the browser cannot tell whether downstream services are healthy.

Express validates configuration with Zod before listening. The app module sets up Helmet, CORS, logging, parsing and errors. The server module owns the listener and drains requests before closing the database pool on SIGINT or SIGTERM.

| GET path on Express | Check |
| --- | --- |
| /api/health | Express can serve requests |
| /api/health/database | A pooled connection to the configured database executes SELECT 1 |
| /api/health/ai | FastAPI replies to /health with a service name and ok status before timeout |

Success returns HTTP 200 with success and data fields. Dependency failures return 503 with success set to false and a safe error string. Unexpected application errors return 500. Requests never return credentials or raw exceptions.

FastAPI owns [model loading and inference](AI-VISION.md). Its current health check confirms HTTP availability only. The root returns metadata and /docs provides Swagger UI. MySQL stores the Phase 2 [schema](DATABASE.md). Express controls identity, role checks, refresh rotation and auditing. React stores only the current access token and profile in memory. The browser manages the HttpOnly refresh cookie.

[Phase 6 duplicate review](DUPLICATES.md) uses authenticated image hashing in FastAPI. Express owns the time and location checks, candidate matching, review transactions and linked collection tracking.

[Bin overflow prediction](OVERFLOW.md) uses an offline training CLI, a process-local Joblib model in FastAPI, and the existing authenticated Express client. Express alone owns reading snapshots, MySQL persistence, ward checks and reviewable audit events. The React UI keeps manual and simulated histories separate.

[Phase 8](INTELLIGENCE.md) sends coordinates, report IDs, dates, ward IDs, statuses and available weights to FastAPI for historical clustering. Express calculates risk and priority, persists snapshots and handles administrator review.

[Phase 9 routing](ROUTING.md) keeps eligibility, reservations, dispatch and task transitions in Express. FastAPI receives coordinates, stop keys, estimates, priorities and vehicle constraints. Optional OSRM receives only coordinates and routing options. Protect location data by using a trusted private OSRM deployment. The browser never calls the solver or OSRM directly.

[Recycling pickups](RECYCLING.md) use the React dashboards, Express and MySQL. Express shares the existing authenticated upload pipeline, worker checks, private file store and audit helpers. Recycling has its own review and completion lifecycle. It has no dependency on the vision service.

[Phase 11 municipal reporting](ANALYTICS.md) reads MySQL through the authenticated Express administrator router. Domain services share one transaction per report, UTC boundaries and ward and source rules. They aggregate fact records before combining domains by ward. The React dashboard uses Recharts and Leaflet with tabular alternatives. CSV generation uses the same scoped services. No FastAPI call, new model, scheduled job or external reporting service is involved.
