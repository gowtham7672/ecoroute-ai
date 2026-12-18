# Phase 6 duplicate complaint review

## How a report is checked

Express commits a citizen's report and sanitized photos before calling FastAPI. ImageHash computes a 64-bit perceptual hash (pHash) from each Pillow image. No YOLO weights are loaded by either duplicate endpoint. The independent Phase 5 analysis still runs for submitted photos.

Express searches active primary complaints (OPEN, VERIFIED, ASSIGNED, IN_PROGRESS) using the existing time, status and latitude indexes, in batches of 200. A retry searches both directions in submission time. The application compares every available image combination using 64-bit XOR and bit counting locally to avoid an HTTP call per pair. FastAPI also exposes this operation for independent verification.

All three limits are inclusive. Configure them in backend/.env and restart Express.

| Setting | Default | Comparison |
| --- | --- | --- |
| DUPLICATE_HASH_DISTANCE | 8 | Minimum differing bits across photo pairs, 0–64 |
| DUPLICATE_RADIUS_M | 100 | Haversine metres using a 6,371,000 m Earth radius |
| DUPLICATE_WINDOW_HOURS | 24 | Absolute UTC submission gap, checked in seconds |

A match starts PENDING. The lowest distance determines the displayed photo pair. Hash similarity is 100 × (64 − distance) / 64. It is not a probability. Exact copies and resized images often work well. **Perceptual hashing cannot reliably match the same garbage pile photographed from substantially different angles.** Cropping, lighting and occlusion can also hide matches. Similar scenes and low-detail images can collide. An administrator must review the evidence. No report is automatically rejected.

## Internal FastAPI API

Use the existing private AI_SERVICE_TOKEN in both services. In local Swagger at http://127.0.0.1:8000/docs choose Authorize and enter just the token. Never put it in React or a public URL. Both endpoints require HTTP Bearer authentication.

| Method and path | Input | HTTP 200 body |
| --- | --- | --- |
| POST /api/v1/duplicates/hash | Multipart image, still JPEG, PNG or WebP up to 5 MiB, 20 MP and 9000 px per side | JSON object with hash, a 16-character hexadecimal string |
| POST /api/v1/duplicates/compare | JSON object with hash1 and hash2, both exactly 16 hexadecimal characters | JSON object with distance, an integer 0–64 |

401 indicates failed authentication. Invalid image data returns 415, oversize input 413 and invalid request fields 422. Use a private network and limit request bodies at ingress.

## Express API

Use the administrator JWT on all routes below. Standard success envelopes contain data. List responses have items and more. Page defaults to 1 and limit to 20 (maximum 100).

| Method and path | Behavior |
| --- | --- |
| GET /api/admin/duplicates?status=PENDING&page=1&limit=20 | Filter by PENDING, CONFIRMED or DISMISSED |
| GET /api/admin/duplicates/:id | Match, evidence image IDs, complaint numbers, titles, addresses, coordinates, times, status, hashDistance, metres and seconds |
| PATCH /api/admin/duplicates/:id/confirm | Empty JSON object. Link collection and record the reviewer |
| PATCH /api/admin/duplicates/:id/dismiss | Empty JSON object. Keep independent collections |
| GET /api/admin/duplicates/unchecked | Active primary reports awaiting a first check or retry |
| POST /api/admin/duplicates/retry/:complaintId | Empty JSON object. Hash missing photos and rescan |

Review changes lock the complaints in ID order, require PENDING and commit with the audit record. An existing collection takes precedence, otherwise the lower ID leads. A secondary complaint cannot be assigned again. Linked citizens keep their own history and receive assignment, progress and resolution updates without access to another person's photos. Existing primary reports with linked collections cannot be rejected. A 409 indicates stale review, an inactive or conflicting report, or two existing tasks. No tasks are cancelled automatically. Dismissal survives retries.

Complaint details include duplicateCheck, duplicateStatus and linkedStatus. Existing private image routes enforce ownership, assignment and administrator permissions. No raw hashes or other reporters' identities are included in citizen responses.

## Recovery and verification

A service failure leaves the complaint intact. Usable hashes are saved even if another photo failed. The admin **Needs a check** view includes active pre-migration reports and interrupted checks. Run each outstanding check after upgrading or restoring FastAPI. A partial retry returns 424. There is no scheduled background worker. A match requires an available hash on both sides.

From the repository root with FastAPI running, a local test MySQL account and ai-service/garbage.png present, run the live test in a disposable database.

```bash
TEST_MYSQL=1 TEST_DUPLICATE_FLOW=1 TEST_DUPLICATES=1 TEST_VISION=1 npm test --prefix backend
```

The normal MySQL and Chrome suites use synthetic service fixtures. The live command uses the actual configured service, uploads original and resized photos, checks the queue and confirms the pair. Use local test data only.

## Manual check

1. In a local test installation, submit two citizen reports with the same photo at 17.4000, 78.5000 and 17.4004, 78.5000 within 24 hours. Include another unrelated photo on the second report.
2. Open /admin/duplicates. Inspect the matching photos, times, distance and map. Confirm the match and check Confirmed. Verify and assign only the primary report. Check both timelines after worker completion.
3. Repeat with a fresh pair elsewhere and dismiss it. Check Dismissed. Move a third copy over 100 m away and verify it does not match that pair.
4. Stop FastAPI and submit a report. Verify it is saved. Restart FastAPI and use Needs a check. Retry Phase 5 analysis separately if required.
