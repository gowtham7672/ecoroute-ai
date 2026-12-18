# Phase 5 photo review

React sends citizen photos only to authenticated Express routes. Express saves the Phase 4 sanitized WebP files and commits the complaint before contacting FastAPI. Only bytes, a generated filename and location type cross the internal boundary. FastAPI accepts an optional description but ignores free text. It never connects to MySQL.

## Setup

Use the root README for MySQL, Node and base environment setup. Back up the database and private uploads before migration. From the root with Python 3.14 on Linux:

```bash
npm run db:migrate --prefix backend
cd ai-service
python3 -m venv .venv
.venv/bin/python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.venv/bin/python -m pip install -r requirements.txt
```

Follow the [verified download and license notes](../ai-service/models/README.md) for the YOLO11n COCO fallback, ordered labels and limitations. Merge the new .env.example settings into each server's private .env. Generate a secret locally with `openssl rand -hex 32` and set the same AI_SERVICE_TOKEN in both. Empty tokens disable inference. Keep FastAPI on loopback or a private network with TLS, request size limits and no public ingress. Use AI_SERVICE_TIMEOUT_MS=30000. Start in three separate terminals from the root.

```bash
(cd ai-service && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000)
(cd backend && npm run dev)
(cd frontend && npm run dev)
```

Use one Uvicorn worker. The model loads lazily once per process. One prediction runs at a time with a five-second queue wait. Defaults are CPU, 896 pixels, 0.35 confidence and at most 100 boxes. For a compatible GPU install matching CUDA PyTorch and torchvision builds and set AI_DEVICE=cuda:0. Restart after config changes.

## Internal API

Under /api/v1/vision, GET /health checks load readiness and GET /model-info describes the pinned classes, threshold and provenance. POST /detect and POST /analyze-dumping share a multipart handler. Send Authorization Bearer with the shared token, image (still JPEG, PNG or WebP up to 5 MiB, 20 MP and 9000 pixels per side), optional location_type and optional complaint_description. Responses include pixel coordinates in the oriented image, object confidence, model hash, elapsed milliseconds including cold initialization and assessment.

Only bottle and cup detections are returned. waste_category is null. The legacy visible_waste_count field counts candidate containers, including potentially legitimate items. The evidence score counts up to three container boxes and adds one for a reported STREET or PUBLIC_SPACE when at least three boxes exist. Only four points triggers possible dumping and mandatory review. This heuristic can count overlapping detections or legitimate objects. It is neither a probability nor a legal decision. Other cases are uncertain. Review is independent of complaint verification.

## Express and storage

- POST /api/complaints returns aiStatus per image. Each image is processed sequentially with one POST and no automatic retry. Allow three service timeouts plus upload overhead.
- GET /api/complaints/:id/ai-analysis and GET /api/complaints/:id/ai-analysis/images/:imageId/annotated reuse owner, assigned worker and administrator checks.
- GET /api/admin/ai/detections?page=1&limit=20 returns image pages with nested detections and global latest-result distributions. Counts refer to photos, not unique complaints. Failed retries retain prior successful observations.
- POST /api/admin/ai/reprocess/:imageId retries or replaces a result. PATCH /api/admin/ai/review/:imageId accepts attempt, decision (APPROVED, REJECTED or CORRECTED) and a note up to 500 characters. Notes explain corrections without changing model evidence. A new successful run resets review.

Migration 003 stores attempt, state, safe error, model, runtime, timestamp, assessment, review and derived path on complaint_images. Existing photos start NOT_RUN. New photos move from PENDING to COMPLETED or FAILED. Express draws boxes with Sharp in private annotations/*.webp. A row lock and attempt check guard transactional replacement of ai_detections, including empty results. On failure the original complaint remains accessible. A crash can leave PENDING or orphaned derivatives. Retry from administrator details and reconcile unused files against database references.

## Troubleshooting and tests

Run the README checks. The MySQL and Chrome tests use synthetic HTTP fixtures in disposable databases. The Python live smoke test skips only if the configured file is absent. Run ` .venv/bin/python -m pytest -s tests/test_vision.py` from ai-service. A blank test photo checks execution only. Check vision health separately from /health, which only checks connectivity. For 503 check the file checksum, model labels, device, available memory, pip check and concurrency. For 401 check both secrets. For slow cold starts call vision health before submitting. No accuracy or throughput guarantee is available.

With FastAPI running and the shared token configured, run `TEST_VISION=1 node --test vision.test.js` from backend to send a generated blank WebP through the real Express service client. For a real photo check, run `python test_yolo_local.py` from ai-service with garbage.png present and the service environment active.

Phase 11 adds two optional fields to the existing administrator review payload. dumpingConfirmed accepts true, false or null. verifiedMaterial accepts a [material code](RECYCLING.md) or null. Omission retains an existing finding, explicit null clears it and successful reprocessing resets review findings. Approval alone does not verify either fact. Record only independently established findings. These fields are excluded from citizen photo analysis responses.
