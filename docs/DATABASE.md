# MySQL 8.0.16+ database

All application dates use UTC. Worker references point to profile IDs. Actors reference users. Keep the lower complaint ID first in duplicate pairs. Scores use percentages except confidence (0–1). Only session rows cascade on user deletion. Audit targets use entity_type and entity_id without a polymorphic foreign key.

| Table | Purpose |
| --- | --- |
| users | Accounts and current permissions |
| refresh_tokens | Hashed sessions |
| wards | Service areas |
| worker_profiles | Employee assignments |
| vehicles | Fleet and optional assignment |
| complaints | Citizen reports and priority rationale |
| complaint_images | Photo references and fingerprints |
| complaint_status_history | Report transitions |
| ai_detections | Versioned image observations |
| duplicate_matches | Candidate report pairs |
| waste_bins | Virtual inventory |
| bin_readings | Fill samples with provenance |
| bin_predictions | Forecasts with provenance |
| waste_hotspots | Ward clusters over time |
| collection_tasks | Single target assignments |
| task_evidence | Before and after photos |
| task_status_history | Assignment transitions |
| collection_routes | Daily vehicle plans |
| route_stops | Ordered visits |
| recycling_listings | Material offers |
| recycling_requests | Pickup requests |
| audit_logs | Administrative events |
| schema_migrations | Applied filenames and UTC times |

```mermaid
erDiagram
  users ||--o{ refresh_tokens : user_id
  users ||--o| worker_profiles : user_id
  wards ||--o{ worker_profiles : ward_id
  worker_profiles |o--o{ vehicles : assigned_worker_id
  users ||--o{ complaints : citizen_id
  wards ||--o{ complaints : ward_id
  users |o--o{ complaints : verified_by
  complaints ||--o{ complaint_images : complaint_id
  complaints ||--o{ complaint_status_history : complaint_id
  users ||--o{ complaint_status_history : changed_by
  complaint_images ||--o{ ai_detections : complaint_image_id
  complaints ||--o{ duplicate_matches : complaint_id
  complaints ||--o{ duplicate_matches : matched_complaint_id
  wards ||--o{ waste_bins : ward_id
  waste_bins ||--o{ bin_readings : bin_id
  waste_bins ||--o{ bin_predictions : bin_id
  wards ||--o{ waste_hotspots : ward_id
  complaints |o--o{ collection_tasks : complaint_id
  waste_bins |o--o{ collection_tasks : bin_id
  worker_profiles ||--o{ collection_tasks : worker_id
  users ||--o{ collection_tasks : assigned_by
  collection_tasks ||--o{ task_evidence : task_id
  users ||--o{ task_evidence : uploaded_by
  collection_tasks ||--o{ task_status_history : task_id
  users ||--o{ task_status_history : changed_by
  worker_profiles ||--o{ collection_routes : worker_id
  vehicles ||--o{ collection_routes : vehicle_id
  users ||--o{ collection_routes : created_by
  collection_routes ||--o{ route_stops : route_id
  collection_tasks ||--o{ route_stops : task_id
  users ||--o{ recycling_listings : citizen_id
  wards ||--o{ recycling_listings : ward_id
  recycling_listings ||--o{ recycling_requests : listing_id
  users ||--o{ recycling_requests : requested_by
  worker_profiles |o--o{ recycling_requests : assigned_worker_id
  users ||--o{ audit_logs : user_id
```

## Recovery

Back up before applying migrations. Run one migration process at a time. Files contain simple semicolon-separated SQL statements. MySQL commits DDL implicitly. After failure inspect SHOW CREATE TABLE and schema_migrations against the reported file and statement. Restore a verified backup or manually complete missing statements in order, verify all definitions and record the filename in schema_migrations only after full verification. Resume db:migrate. Never rerun partial DDL blindly or edit recorded files.

## Phase 4 migration

Run `npm run db:migrate --prefix backend` on the existing schema. Migration `002_collections.sql` leaves 001 intact. Back up before changing a populated installation. Before upgrading check for duplicate unfinished tasks on a target and repeated evidence stages per task. Resolve conflicts without deleting history before applying the unique constraints.

- The generated collection_tasks.active_target is C plus complaint ID or B plus bin ID. It is NULL for completed or cancelled tasks. A unique index prevents concurrent active assignments while allowing repeat visits after completion. The original exclusive target check remains. Additional indexes cover worker schedules, task states and complaint review.
- The complaint flow is OPEN → VERIFIED → ASSIGNED → IN_PROGRESS → RESOLVED or OPEN → REJECTED. rejection_reason is citizen-visible. priority_level and priority_explanation record manual selection or the assignment default. Phase 8 adds calculated scores and reasons for manual changes.
- Tasks flow from ASSIGNED through IN_PROGRESS to COMPLETED. Express locks the target or task and enforces transitions in transactions with corresponding history. Worker IDs reference worker_profiles. uploaded_by and changed_by reference users. Evidence is unique per task and stage. Work notes are private to the assigned worker and administrators.
- Both photo tables add size_bytes, width and height for the stored WebP. Existing storage_path holds a private relative key. Back up the configured private storage with the database.
- waste_bins.fill_source records MANUAL edits and COLLECTION resets separately from is_demo. Unknown fill may be NULL. No reading series, predictions or historical simulations are inserted.

## Phase 5

See [migration 003 and review workflow](AI-VISION.md#express-and-storage).

## Phase 6

Migration 004 reuses complaint_images.perceptual_hash, the ordered pair check and unique key on duplicate_matches, and the complaint search indexes. It adds the two evidence image references, exact elapsed seconds alongside whole minutes, review metadata and queue constraints. complaints.duplicate_of_id points to the primary report. duplicate_check tracks NOT_RUN, FAILED and COMPLETED independently of Phase 5. No photos are deleted. See [duplicate review](DUPLICATES.md) for the upgrade checks and retry procedure.

## Phase 7

Migration 005 extends waste_bins, bin_readings and bin_predictions without rewriting existing records. Bin readings snapshot capacity, area, actor and last collection. Completed bin tasks create zero-fill collection events. Simulation keys make the optional demo import repeatable. Forecast rows link to a reading and preserve source, model version, generated time, target, horizon, risk and simulated training provenance. [Implementation and API](OVERFLOW.md).

## Phase 8

Migration 006 creates hotspot_runs and links new waste_hotspots rows to their run. Existing rows remain untouched. The largest member ward (lowest ID on ties) is the summary ward. JSON preserves all wards and the measured properties. hotspot_members links the selected reports to each cluster. priority_scores stores calculation snapshots, inputs and weights. priority_overrides records administrator decisions, including null levels on restoration. Both histories include actor and time and are indexed by complaint and ID. The current numeric score and effective level remain on complaints for sorting and assignment. See [rules and API](INTELLIGENCE.md).

## Phase 9

[Migration 007](../database/migrations/007_routing.sql) extends vehicles with name and activation. Existing registrations remain usable as display names. Depots have bounded coordinates and immutable demo mode through the API. route_runs references its creator and both depots. The JSON parameters preserve selected vehicles, workers, demands, notes, priorities, task IDs and locations. The result records solver settings, routes, time, distance sources, utilization, comparison and all omissions. Drafts and demo previews create no tasks.

route_claims uses a unique resource key per vehicle, worker and target. Assignment claims resources transactionally. Publication populates collection_routes and route_stops using existing worker, vehicle and task foreign keys. Run and vehicle pairs are unique. The legacy per-vehicle baseline_distance_km field records that vehicle's served subset in original input order, using the feasible optimized sequence if the original order crosses an unreachable arc. The UI uses only the separate fleet baseline in route_runs.result. Cancellation and completion release reservations. All stops retain their history. See [routing API and lifecycle](ROUTING.md).

## Phase 10

[Migration 008](../database/migrations/008_recycling.sql) extends recycling_listings with preferred pickup dates and owner and review indexes. recycling_requests holds scheduling, staff references, decisions, problem reports, material condition, actual kilograms and review timestamps. A unique generated key identifies a single municipal request per listing. It is null for legacy requests. Phase 10 reads only managed pairs. Existing image URLs are never served by the private upload API.

recycling_photos links sanitized listing photos and worker evidence to the listing and uploader. recycling_history links each action, status, timestamp and applicable reason to its listing and actor. Mutations lock the listing and request, update both statuses and write history and audit entries in the same transaction. The worker record serializes competing bookings. Completion requires a verifier and recorded weight. Aggregates read completed requests directly, without joining photo or history rows. See [recycling API and statistics](RECYCLING.md).

## Phase 11

[009](../database/migrations/009_analytics.sql) adds nullable administrator findings to complaint_images. Existing reviews remain unclassified. Reporting indexes cover task and listing creation, route mode and creation, duplicate pairs, overrides and hotspot runs. [010](../database/migrations/010_reporting_events.sql) indexes complaint resolution and task completion timestamps independently of creation. No analytics tables or backfill are required.

Before indexing, EXPLAIN showed full scans with no candidate keys for the task, listing, duplicate, override and hotspot creation windows and the two event windows. Afterwards MySQL selected the new covering indexes for these count probes. The development optimizer still preferred the existing mode_runs key for the small route table. Index scans on a small database do not establish production throughput. The isolated analytics suite checks for candidate keys on date predicates. See [analytics definitions](ANALYTICS.md).
