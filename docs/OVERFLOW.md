# Phase 7 · Bin overflow prediction

## What the numbers mean

Each estimate is the percentage of capacity expected 24 or 48 hours **after the last observation**, assuming no intervening collection. Neither a confidence probability nor an exact overflow time is inferred. A reading that reaches capacity is clipped to 100%. The model is trained entirely on simulated data, including when its inputs come from manual observations. Do not use these metrics to claim municipal accuracy or automatically dispatch workers.

The manual view records observations and actual collection resets. Demo bins carry a separate demo flag. The simulated view uses a fixed historical timeline from January 6 through April 5, 2025 UTC, even when forecasts are generated today. Its events have no effect on operational fills, collection assignments or completion records. A scenario target date in the past is expected.

## Reproduce on an existing Phase 6 installation

Use the existing Python environment. From the repository root, back up the development database, then run the following. The normal seed is only needed when the ten 200 kg demo bins do not exist.

```bash
conda activate ecoroute-ai
python -m pip install -r ai-service/requirements.txt
npm run db:migrate --prefix backend
npm run db:seed --prefix backend
(cd ai-service && python -m app.services.prediction.dataset)
(cd ai-service && python -m app.services.prediction.train)
(cd backend && node scripts/simulated-readings.js)
```

The optional import accepts only the ten matching demo codes and 200 kg capacity. Repeated runs use a unique bin/time key. It leaves existing rows intact. The generated JSON and Joblib file are local and ignored by Git. Load only trusted locally trained Joblib artifacts. Restart FastAPI after training or changing thresholds. Each process lazily loads one model and reuses it. If the file is missing, predictions return 503 and manual bin functions remain available.

Start in three terminals from the project root with the existing shared AI_SERVICE_TOKEN configured privately on both servers.

```bash
(cd ai-service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload)
npm run dev --prefix backend
npm run dev --prefix frontend
```

## Data, split and evaluation

Seed 702 generates 40 virtual bins with 360 readings each at six-hour intervals. The simulator varies capacity, area, weekday and time of day, adds stochastic deposits, and resets collected bins. It tracks each interval's deposit separately from recorded fill. Training labels sum the next four or eight deposits on top of the observed fill, capped at 100. Thus the targets retain deposits across pickups and never use the reset as a drop in future demand. Future deposits are excluded from model inputs.

Features include current fill, capacity, UTC hour and weekday, weekend, one-hot area, hours since collection (−1 for unknown), mean accumulation per hour, most recent usable hourly trend and horizon. The last 12 observations supply rates. Reset and decreasing intervals do not contribute. Require at least three distinct readings over at least two hours with one usable interval. The most recent observation wins a timestamp tie. Area or capacity changes restart the eligible window. Insufficient history yields no predictions. Irregular readings, missing collection reports and capacities outside training coverage (100–400 kg) can reduce reliability.

A 48-tree RandomForestRegressor with depth capped at 12 runs on one CPU thread. The first 30 training bins exclude all ten demo bins. Only labels ending before March 19, 2025 UTC enter the 16,800 training examples. Evaluation uses only the ten unseen demo bins with origins on or after that date. Prediction and scoring both bound estimates between current fill and 100. Overlapping windows are correlated. The 24 h and 48 h estimates are separately evaluated.

Measured on **simulated** data with scikit-learn 1.10.0 and model overflow-rf-v1-3b3dad2b3354. MAE and RMSE use fill percentage points.

| Horizon | Samples | MAE | RMSE | R² |
| --- | ---: | ---: | ---: | ---: |
| 24 h | 680 | 4.2229 | 5.8940 | 0.9467 |
| 48 h | 640 | 4.7132 | 7.3593 | 0.8703 |

Set OVERFLOW_MEDIUM, OVERFLOW_HIGH and OVERFLOW_CRITICAL in ai-service/.env. Defaults are 60, 80 and 95. Thresholds must be strictly increasing in (0,100]. A threshold belongs to the higher risk band. Values below the first are LOW. Reforecast after threshold changes. Saved results retain their original risk.

## Express API

All paths below start with /api/overflow and require a JWT. Success uses the existing success/data envelope. Admin access is required except where specified. Use MANUAL (default) or SIMULATED for source. React never sends an internal service credential.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /?source=MANUAL | Active bins and latest predictions for the current reading. Workers see only manual bins in their assigned ward |
| GET | /?source=SIMULATED&urgent=true | Bins with peak HIGH or CRITICAL risk. Expired manual targets do not count |
| GET | /:id/history?source=MANUAL | Latest 360 readings and collection events in time order |
| POST | /:id/readings | Admin or same-ward worker. JSON fill (0–100, two decimals), area and optional recordedAt (ISO UTC). Returns 201 |
| POST | /:id/forecast | JSON with source. Generate both horizons for one active bin |
| POST | /batch | Same body. All active bins in the chosen source, independent of the display filter |
| GET | /model-info | Actual artifact version, training source, thresholds and held-out metrics |

Areas are RESIDENTIAL, MARKET, COMMERCIAL, PUBLIC and OTHER. New dated manual readings must follow the previous observation and collection, and cannot be in the future. Bin edits with explicit fill and completed bin tasks also snapshot readings. Results are tied to the exact reading. A newer reading hides stale results while retaining prior predictions for audit. Forecasts are committed in groups of at most 100 bins with row locks and audit entries. A later group failure can leave earlier groups committed. Refresh before retrying. Input errors return 400, unauthorized or forbidden requests 401/403, state conflicts 409 and unavailable prediction service 503.

## Private FastAPI API

Use HTTP Bearer service authorization in local Swagger at http://127.0.0.1:8000/docs. All paths use /api/v1/predictions.

- GET /health checks artifact readiness.
- GET /model-info returns feature names, version, training and evaluation metadata, risk thresholds and horizons.
- POST /overflow takes one bin as below. Use ordered snapshots with timezone-aware timestamps. Example input is simulated.
- POST /overflow/batch takes an object with a bins array of 1–100 unique bins.

```json
{"binId":1,"source":"SIMULATED","history":[
 {"at":"2025-03-25T00:00:00Z","area":"MARKET","capacity":200,"fill":0,"collection":true,"last":"2025-03-25T00:00:00Z"},
 {"at":"2025-03-25T06:00:00Z","area":"MARKET","capacity":200,"fill":8,"collection":false,"last":"2025-03-25T00:00:00Z"},
 {"at":"2025-03-25T12:00:00Z","area":"MARKET","capacity":200,"fill":21,"collection":false,"last":"2025-03-25T00:00:00Z"}
]}
```

Both POST routes return generatedAt, trainingSource, version and results. Each result includes binId, source, status and predictions with horizon, fill, risk and target. INSUFFICIENT_HISTORY returns an empty prediction list. Invalid inputs return 422. No model training occurs in the request path.

## Verification

Run from the project root with the AI environment activated. The live MySQL suite needs a local account permitted to create and drop disposable databases and a running FastAPI instance.

```bash
(cd ai-service && python -m pytest -q)
npm test --prefix backend
TEST_MYSQL=1 npm test --prefix backend
TEST_MYSQL=1 TEST_OVERFLOW=1 npm test --prefix backend
npm run build --prefix frontend
```

For Chrome use the README browser setup and add TEST_OVERFLOW=1 to its browser test command. Run the Phase 4–6 browser command separately.

1. Sign in as administrator at /admin/overflow, choose Simulated scenario, then Forecast all bins. Check both horizons, risk colors, historical chart, model metrics and persistence after reload. Filter by area and run a single forecast.
2. On a test bin in Manual readings, enter genuine observations in order. A single observation should yield insufficient history. Supply two more over at least two hours and reforecast.
3. A worker can use /worker/readings only for active bins in the assigned ward. Complete a bin task and check the zero-fill collection event in the admin log.
4. Stop FastAPI on a test instance. Confirm manual submission still works and model operations show an error. Restart and retry.
