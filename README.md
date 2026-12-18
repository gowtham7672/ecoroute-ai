# EcoRoute AI

**AI-powered Smart Waste Management & Municipal Intelligence Platform**

EcoRoute AI is a software-only platform that connects citizens, collection workers and municipal administrators. It integrates computer vision, machine learning, geospatial analysis and vehicle routing into a complete waste-management workflow without requiring IoT hardware.

![Status](https://img.shields.io/badge/status-local%20demo%20ready-059669) ![Version](https://img.shields.io/badge/version-1.0.0-blue) ![Tests](https://img.shields.io/badge/test%20executions-192%20passed-059669)

> Development release: all 12 planned phases implemented. Real-world municipal deployment and model validation remain future work.

## Dashboard

![Municipal analytics dashboard](docs/images/analytics.png)

## Problem and solution

Delayed complaint resolution, duplicate reports, inefficient collection routes and limited visibility into bin conditions make waste management difficult. EcoRoute AI centralizes these workflows and provides decision support through image analysis, overflow forecasts, historical hotspot analysis, priority scoring and capacity-constrained route optimization.

## Key features

| Capability | Implementation |
| --- | --- |
| Waste object detection | YOLO11n detects supported objects (bottles and cups), with bounding boxes and confidence scores. |
| Suspected illegal dumping | Rule-based assessment followed by administrator verification. |
| Duplicate complaint detection | 64-bit perceptual hashing, Hamming distance, geographic distance and time-window filtering. |
| Bin overflow forecasting | Random Forest regression for 24-hour and 48-hour fill forecasts. |
| Waste hotspots | DBSCAN clustering of eligible historical complaints using geographic distance. |
| Intelligent priority scoring | Explainable weighted scoring with audited administrator overrides. |
| Collection route optimization | Google OR-Tools capacity-constrained vehicle routing, optional OSRM integration and Haversine fallback. |
| Recycling marketplace | Pickup requests, approval, scheduling, collection evidence and verified recycled weight. |
| Municipal analytics | MySQL-backed KPIs, ward comparisons, charts, maps and filtered CSV reports. |

## User roles

| Citizen | Collection worker | Administrator |
| --- | --- | --- |
| Register and manage profile | View assigned tasks | Review complaints and AI findings |
| Submit photo and location | Update collection status | Manage bins, workers and vehicles |
| Track complaints | Upload collection evidence | Forecast overflow and analyze hotspots |
| Find operational bins | Record manual bin readings | Calculate priorities and publish routes |
| Request recycling pickup | Follow routes and collect recyclables | Verify recycling and export analytics |

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, Axios, React Router, Leaflet, OpenStreetMap |
| Backend | Node.js, Express, REST APIs, JWT, role-based access control |
| Database | MySQL 8, foreign keys, indexes, SQL migrations |
| AI service | Python 3.12, FastAPI, Uvicorn |
| Intelligence | Ultralytics YOLO11n, PyTorch, ImageHash, scikit-learn, pandas, joblib, Google OR-Tools |
| Testing | Node test suites, MySQL integration tests, pytest, Chrome browser regression tests |

## Architecture

```mermaid
flowchart TD
    C[Citizen] --> UI[React frontend]
    W[Collection worker] --> UI
    A[Administrator] --> UI
    UI -->|REST / JWT| API[Express backend]
    API --> DB[(MySQL)]
    API --> P[Weighted priority scoring]
    API -->|Authenticated HTTP| AI[FastAPI AI service]
    AI --> V[YOLO11n detection]
    AI --> H[Perceptual hashing]
    AI --> F[Random Forest forecasting]
    AI --> D[DBSCAN clustering]
    AI --> R[OR-Tools routing]
    R -. Optional .-> O[OSRM]
    UI --> M[Leaflet / OpenStreetMap]
```

Express owns authentication, authorization, business workflows and persistence. FastAPI provides intelligence services. Persisted analytics and ordinary complaint and recycling workflows can remain available during AI service outages.

## Intelligence algorithms

### Object detection and duplicate review

YOLO11n runs CPU inference and returns bounding boxes and confidence scores for supported COCO classes. Administrators review suspected dumping and verify materials; detection alone does not establish material composition or illegal dumping.

Duplicate candidates must satisfy all three default conditions: Hamming distance of at most 8, geographic separation of at most 100 metres, and submission within 24 hours. Administrators confirm or dismiss candidates; reports are not automatically rejected.

### Overflow forecasting

Random Forest regression uses simulated historical bin readings and collection events to estimate fill levels. Forecasts require eligible readings and assume no intervening collection. Risk bands are low (<60%), medium (60–<80%), high (80–<95%) and critical (≥95%).

### Hotspots and priorities

DBSCAN groups eligible complaints using Haversine distance (default radius 250 m, minimum 3 samples, 30-day window). Clusters describe historical activity, not guaranteed future incidents.

| Priority factor | Weight |
| --- | ---: |
| Waste quantity | 25% |
| Overflow risk | 30% |
| Complaint frequency | 15% |
| Location importance | 20% |
| Waiting time | 10% |

Missing factors are excluded and available weights are rescaled. Administrator overrides are audited.

### Route optimization and recycling

OR-Tools solves capacity-constrained collection routing with vehicle and stop eligibility, unassigned-stop explanations and baseline comparisons. Road-network distances require an authorized OSRM service; otherwise Haversine estimates are explicitly labelled. Recycling scheduling reserves a default 30-minute pickup interval plus a 15-minute buffer, with transactional overlap checks.

## Repository structure

```text
ecoroute-ai/
├── frontend/                 # React application
│   └── src/
├── backend/                  # Express API and business logic
│   ├── src/
│   └── scripts/
├── ai-service/               # FastAPI and intelligence algorithms
│   ├── app/
│   ├── tests/
│   ├── models/               # Local model artifacts
│   └── requirements.txt
├── database/
│   └── migrations/           # 10 applied SQL migrations in final local report
├── docs/                     # Architecture, algorithms and verification
│   ├── images/
│   ├── FINAL-REPORT.md
│   └── ROADMAP.md
├── AGENTS.md
└── README.md
```

## Local installation

### 1. Prerequisites

Install Git, Node.js and npm (compatible with the repository manifests), MySQL 8, Python 3.12 and optionally Conda. CPU inference is supported; a GPU is not required.

### 2. Clone and install

```bash
git clone https://github.com/gowtham7672/ecoroute-ai.git
cd ecoroute-ai
npm ci --prefix frontend
npm ci --prefix backend
conda create -n ecoroute-ai python=3.12 -y
conda activate ecoroute-ai
python -m pip install -r ai-service/requirements.txt
```

Use the repository's documented CPU-compatible PyTorch installation if required by your platform. See [final report](docs/FINAL-REPORT.md) and [AI vision documentation](docs/AI-VISION.md) for model setup.

### 3. Environment configuration

Copy the repository's `.env.example` files to local `.env` files where provided. Follow the actual example files for exact variable names and required values.

Configure MySQL connection credentials, JWT secrets, frontend origin (`http://localhost:5173`), AI service URL (`http://127.0.0.1:8000`) and a matching private `AI_SERVICE_TOKEN` in Express and FastAPI. Never commit secrets. Generate fresh credentials for each installation.

Optional backend settings:

```dotenv
PICKUP_DURATION_MINUTES=30
PICKUP_BUFFER_MINUTES=15
```

Optional AI service settings:

```dotenv
OSRM_BASE_URL=
OSRM_TIMEOUT=2
ROUTE_SOLVER_SECONDS=2
```

Leave OSRM unset to use labelled Haversine estimates.

### 4. Initialize MySQL

Create a local database and application database user matching your environment configuration. From the repository root:

```bash
npm run db:migrate --prefix backend
npm run db:admin --prefix backend
```

Follow the administrator script's documented inputs and password requirements. Do not use public default credentials.

### 5. Prepare AI artifacts

Obtain the official YOLO11n weights using the procedure in [AI-VISION.md](docs/AI-VISION.md). The expected local model is `ai-service/models/yolo11n.pt`.

Generate the simulated overflow dataset and train the model:

```bash
cd ai-service
conda activate ecoroute-ai
python -m app.services.prediction.dataset
python -m app.services.prediction.train
cd ..
```

### 6. Optional demonstration data

```bash
cd backend
npm run db:seed
node scripts/simulated-readings.js
cd ..
```

Demonstration bins and simulated readings are not genuine municipal inventory. The citizen map intentionally excludes demonstration bins and may be empty until operational bins are registered. Ten demo locations were corrected using reviewed OpenStreetMap road references; physical installation suitability is not verified.

### 7. Start the application

Run these commands in three separate terminals from the repository root.

**Terminal 1 — AI service**

```bash
cd ai-service
conda activate ecoroute-ai
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 — Backend**

```bash
cd backend
npm run dev
```

**Terminal 3 — Frontend**

```bash
cd frontend
npm run dev
```

| Service | Local URL |
| --- | --- |
| Application | http://localhost:5173 |
| Express health | http://localhost:5000/api/health |
| Database health | http://localhost:5000/api/health/database |
| AI service health | http://127.0.0.1:8000/health |
| FastAPI documentation | http://127.0.0.1:8000/docs |

## Demonstration workflow

1. Register a citizen and submit a waste complaint with a photo and location.
2. Sign in as administrator, review AI findings and duplicate candidates, verify the complaint and assign a worker.
3. Sign in as worker, update collection status and upload completion evidence.
4. In the administrator dashboard, inspect demonstration overflow forecasts, hotspots, priorities and route optimization.
5. Create a recycling request, approve and schedule it, collect it and verify its weight.
6. Review municipal analytics and export a filtered CSV report.

Use disposable test data for demonstrations that modify records.

## Testing and verification

Final Phase 12 reported results:

| Suite | Passed | Failed | Conditional skips |
| --- | ---: | ---: | ---: |
| Backend unit | 9 | 0 | 3 |
| MySQL integration | 25 | 0 | 2 |
| Live vision and duplicates | 12 | 0 | 0 |
| Overflow | 10 | 0 | 2 |
| Hotspots and priority | 10 | 0 | 2 |
| Routing | 10 | 0 | 2 |
| Recycling | 16 | 0 | 2 |
| Analytics | 16 | 0 | 2 |
| Chrome regression | 60 | 0 | 12 |
| Python | 24 | 0 | 0 |
| **Total** | **192** | **0** | **27** |

Counts represent executions across configurations, including repeated tests (46 distinct passing Node test labels and 24 Python test functions). Conditional skips are not passes; complete cross-configuration skip coverage has not been independently confirmed here.

```bash
npm test --prefix backend
TEST_MYSQL=1 TEST_ANALYTICS=1 npm test --prefix backend
(cd ai-service && python -m pytest -q)
npm run build --prefix frontend
```

Run integration tests only against appropriately configured disposable test databases. See [FINAL-REPORT.md](docs/FINAL-REPORT.md) for the full configuration matrix and prerequisites.

### Forecast evaluation (simulated data only)

| Metric | 24 hours | 48 hours |
| --- | ---: | ---: |
| Held-out samples | 680 | 640 |
| MAE | 4.223 | 4.713 |
| RMSE | 5.894 | 7.359 |
| R² | 0.9467 | 0.8703 |

Training used 16,800 examples with chronological separation. These metrics do not establish real-world forecasting accuracy.

### Local analytics benchmark

60 requests, concurrency 4, median latency 126.8 ms, p95 208.1 ms, zero errors. The benchmark used a small disposable dataset, not production-scale traffic.

## Security and reliability

- JWT validation, refresh rotation and revocation, role and ownership authorization.
- Private photo access, upload validation, parameterized queries and authentication rate limiting.
- CSV formula-injection protection, audit history and transactional assignment checks.
- Separate operational and demonstration data, explicit AI failure handling and responsive layouts tested at 320, 375, 768, 1024 and 1366 pixels.

Final npm audits reported zero known advisories. The Python scanner could not match CPU-specific Torch and Torchvision builds. This is a local security review, not an independent penetration test.

## Limitations and future work

- YOLO currently supports bottles and cups; reliable material classification and real-world detection accuracy require labelled local images.
- Overflow forecasts are trained on simulated data; genuine municipal measurements are needed for field validation.
- Historical hotspots are descriptive, and priority weights require municipal policy validation.
- Live OSRM routing is unverified; Haversine distances and scheduling buffers are estimates, not actual travel measurements.
- Physical bin-site approval, production-scale load testing, backup restoration, independent security assessment, full accessibility testing and complete clean-machine installation remain outstanding.
- Cloud deployment has not been performed.

## Documentation

- [Final verification report](docs/FINAL-REPORT.md)
- [Development roadmap](docs/ROADMAP.md)
- [System architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [AI vision](docs/AI-VISION.md)
- [Overflow forecasting](docs/OVERFLOW.md)
- [Hotspots and priority](docs/INTELLIGENCE.md)
- [Route optimization](docs/ROUTING.md)
- [Recycling](docs/RECYCLING.md)
- [Municipal analytics](docs/ANALYTICS.md)

---

EcoRoute AI — integrating applied AI with practical full-stack engineering for smarter waste-management workflows.