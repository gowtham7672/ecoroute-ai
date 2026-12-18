# Phase 10 · Municipal recycling marketplace

The marketplace is a private collection service. There are no public listings, buyers, prices or payments. A citizen selects plastic, paper, cardboard, glass, metal, electronic waste, textiles or other recyclable material. API codes are PLASTIC, PAPER, CARDBOARD, GLASS, METAL, E_WASTE, TEXTILES and OTHER.

The administrator checks the submitted photos and category. The existing COCO fallback detects bottles and cups and cannot reliably identify the material or its weight. Recycling makes no AI requests. No object count or citizen estimate is credited as recycled weight.

## Workflow and privacy

| Status | Next action |
|---|---|
| PENDING | The owner may edit fields or withdraw. An administrator may approve the current category or reject with a reason. |
| APPROVED | An administrator selects an available active worker in the pickup ward and a future pickup time. |
| ASSIGNED | The assigned worker checks instructions and starts the pickup. |
| IN_PROGRESS | The worker uploads private collection evidence and records actual weight and condition. |
| COLLECTED | The administrator reviews evidence and confirms the worker's recorded weight to complete the pickup. |
| COMPLETED, CANCELLED, REJECTED | Terminal. History remains available to the owner and administrators. |

Administrators may cancel pending, approved, assigned or in-progress requests with a reason. Rejection and administrative cancellation reasons are shared with the citizen. Keep private staff information out of these fields. Worker problem reports pause the pickup until an administrator documents resolution or cancels it. Problems, resolution notes, worker IDs, raw collection measurements and evidence photos are private to authorized staff. The citizen sees the final verified weight. The assigned worker's access ends at completion or cancellation.

Electronic waste requires explicit administrator confirmation of specialist arrangements both at approval and scheduling. Confirm authorization outside the application. The software does not certify worker qualifications. If a pickup appears unsafe, pause and report it. Do not handle potentially hazardous material without the appropriate municipal procedure and trained personnel.

The preferred date is a request. The scheduled time is entered locally and transmitted as ISO UTC. Scheduling locks the worker profile and checks current availability, ward and ASSIGNED or IN_PROGRESS bookings inside the same transaction. PICKUP_DURATION_MINUTES (1–480, default 30) plus PICKUP_BUFFER_MINUTES (0–240, default 15) defines a half-open estimated slot at UTC second precision. Two starts exactly 45 minutes apart are allowed under the defaults. Closer starts conflict in either order between pickups or between a pickup and an ordinary task. Ordinary task groups can still share a route start. The same global estimate applies to existing bookings on the next assignment check. Changing it does not rewrite history or reschedule prior conflicts. The buffer is an allowance only. There is no live travel-time, shift or overrun calculation. A worker may start an assigned pickup before its scheduled time.

## Express API

Use the existing Bearer JWT and the /api/recycling prefix. Responses use the standard success and data envelope except for authenticated WebP files. Unauthorized records return 404. Role violations return 403, invalid inputs 400 and conflicting transitions 409.

| Method and suffix | Access and payload |
|---|---|
| POST / | Citizen multipart listing fields plus one to three images under the repeated images field |
| GET / | Role-scoped list. Optional page and limit (up to 100, UI requests 20, omitting both retains legacy full list), search (title), material, wardId, date (preferred YYYY-MM-DD) and status |
| GET /stats | Citizen's personal totals or administrator's overall aggregates |
| GET /:id | Scoped pickup details, history and allowed photo IDs |
| GET /:id/photos/:photoId | Authenticated listing photo or authorized evidence |
| PATCH /:id/edit | Owner, all listing fields as JSON while pending. Keeps original photos |
| PATCH /:id/withdraw | Owner, empty object |
| PATCH /:id/approve | Administrator, material matching the current selection |
| PATCH /:id/reject or /:id/cancel | Administrator, nonblank reason |
| PATCH /:id/assign | Administrator, workerId (profile ID) and scheduledAt (future ISO UTC). Fetch eligible workers via GET /api/admin/eligible-workers?wardId=ID |
| PATCH /:id/start | Assigned worker, empty object |
| PATCH /:id/problem or /:id/resolve | Assigned worker reports a problem, administrator resolves. Both require reason |
| POST /:id/evidence | Assigned worker, multipart images, maximum three evidence photos in total |
| PATCH /:id/collect | Assigned worker, actualKg and condition |
| PATCH /:id/complete | Administrator, verifiedKg equal to actualKg and evidenceVerified set to true |

For E_WASTE, approval and assignment also require specialistConfirmed set to true. Listing fields are title, description (include pickup instructions), material, estimatedKg, address, wardId, latitude, longitude and preferredDate. Use today or later in UTC. Weights must be positive, up to 999999999.999 kg with at most three decimal places. Reasons and condition are limited to 500 characters. Photos follow the existing upload limit and still JPEG, PNG and WebP validation. Private storage paths are never returned.

## Aggregates

Statistics cover all authorized requests regardless of list filters. Total includes cancellations and rejections. Pending counts requests awaiting approval. Scheduled counts ASSIGNED. Pending pickups include APPROVED, ASSIGNED and IN_PROGRESS. Awaiting verification counts COLLECTED. Completion rate is completed divided by total as a percentage, null when empty. Category rows include request counts and verified kilograms. Monthly rows use the UTC completion month. Only COMPLETED rows contribute to verified kilograms. No cumulative counter, carbon estimate or financial metric is maintained.

## Verification

Back up the database, run `npm run db:migrate --prefix backend` and restart the existing development services. No model setup or new environment variables are needed.

```bash
TEST_MYSQL=1 TEST_RECYCLING=1 npm test --prefix backend
npm run build --prefix frontend
```

The automated workflow uses a disposable database and temporary upload directory. For Chrome use the README browser setup with TEST_RECYCLING=1. For hands-on testing use a separate test database and synthetic images.

1. Sign in as a citizen at /citizen/recycling. Select a category, enter a weight, location, date and instructions, preview a photo and submit. Edit the pending fields. Verify another citizen cannot open the listing or photo.
2. At /admin/recycling filter by ward and date. Review photos, confirm the category, approve and schedule an eligible same-ward worker.
3. At /worker/recycling check the map and instructions. Report a problem, have the administrator resolve it and reopen the pickup. Start, upload evidence and submit an actual weight different from the estimate.
4. Before completion check that verified kilograms have not increased. Review the evidence at /admin/recycling and complete once. Check the owner's total and the material breakdown.
5. Use separate test listings for rejection, cancellation and electronic waste review. Verify reasons and terminal states. Repeat submission with FastAPI offline.
