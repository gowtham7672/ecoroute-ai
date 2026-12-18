# Municipal analytics · Phase 11

## Architecture and access

Open /admin/analytics after signing in as an administrator. React calls Express using the existing access token. Each request reads persisted MySQL records within one transaction. The controller and services are in backend/src/controllers/analytics.js and backend/src/services/analytics. Reporting never invokes FastAPI. A service outage leaves the last saved findings in place. Refresh queries the database again without running a model.

The page combines an executive summary, trend and distribution charts, a hotspot map, data tables and downloads. Use the interval selectors for daily, weekly or monthly grouping. Open **View data table** for the numbers behind a chart. Weekly periods begin Monday. The first and last buckets may be partial. Daily complaint and task counts include zero-event dates. Bin and recycling event series show recorded dates or months only.

## API and filters

All endpoints are GET under /api/admin/analytics with the existing administrator JWT. Responses use the standard success and data envelope except CSV. Missing authentication returns 401, insufficient role 403, invalid filters 400 and oversized reporting results 422.

| Endpoint | Content |
|---|---|
| /overview | Metadata and every section in one snapshot |
| /complaints | Intake, resolutions, reviews, detection and priority |
| /bins | Recorded fill, forecast horizons, risk and history |
| /hotspots | Latest eligible stored analysis and cluster properties |
| /workers | Staffing, task performance and collection events |
| /routes | Plan and dispatch metrics, distance sources and utilization |
| /recycling | Verification, material, month and ward aggregates |
| /wards | Comparison of independently aggregated ward totals |
| /export | CSV with required report equal to complaints, workers, bins, hotspots, routes, recycling or wards |

Use days=7, 30 (default) or 90 including today, or both from and to as YYYY-MM-DD instead of days. Dates include both endpoints in UTC. Queries use a half-open interval from midnight on the first day through midnight after the last day. Custom windows span 1–366 calendar days and cannot end in the future. Omit wardId for all wards or use an existing positive ward ID. Select mode=operational (default) or mode=demo. Unknown query keys are rejected. A query returning over 5,000 rows fails without silently truncating totals. Narrow the range or ward for large selections.

Example requests with an existing administrator access token in the shell variable ADMIN_TOKEN:

```bash
curl -fsS -H "Authorization: Bearer $ADMIN_TOKEN" \
  'http://localhost:5000/api/admin/analytics/overview?days=30&mode=operational'
curl -fsS -H "Authorization: Bearer $ADMIN_TOKEN" \
  'http://localhost:5000/api/admin/analytics/export?report=recycling&days=90&mode=demo' \
  -o recycling-demo.csv
```

### Data provenance

Complaints, staff and recycling have no separate simulation flag. They inherit the ward's is_demo flag, including genuine submissions in seeded wards. Complaint tasks inherit the complaint ward. Bin tasks use the bin flag. Bin inventory, vehicles and route runs use their own flags even in a demo ward. The ward comparison includes matching wards and wards with matching activity. Operational bins use MANUAL readings and predictions only. Demo bins use SIMULATED scenario data. Operational priorities ignore simulated score breakdowns. Demo is a separate view and never a supplement to operational values. Unmarked synthetic data entered in an operational ward cannot be distinguished automatically. Do not enter fixtures there.

## KPI dictionary

Period cohorts include records created during the selected dates and show their current outcomes. Historical reports can change after review or completion. Event series instead count events on their actual dates. Snapshots ignore dates and retain ward and mode filters. No denominator produces an unavailable percentage. Unknown quantities, absent comparisons and missing timestamps appear as unavailable. A zero count means there were no qualifying records.

### Complaints, detection and priority

- **Submissions** counts all reports created in the period. **Duplicates** counts those linked through duplicate_of_id. **Independent complaints** counts remaining primary reports, including rejected reports. **Pending** counts OPEN, VERIFIED, ASSIGNED and IN_PROGRESS primary reports in that cohort. **Resolved** counts RESOLVED primary reports. **Resolution rate** is 100 × resolved / independent complaints. Status and ward distributions use the same primary cohort.
- **Mean and median resolution hours** use nonnegative intervals from submission to resolution among resolved primary reports with both timestamps. The median averages both central values for an even sample. Intake uses creation dates. Resolution trends use resolution dates, including earlier submissions. Pending age is measured at query time, in elapsed days.
- **Suspected dumping** counts distinct primary complaints with a completed photo assessment flag. **Confirmed** counts distinct primary complaints with an explicit administrator confirmation. The sets may overlap. General AI review approval and suspected flags do not imply confirmation. Duplicate review counts are pairs created in the period by current decision, attributed to the first complaint's ward, independent of linked-report counts.
- **Verified waste categories** count distinct primary reports per explicitly verified material. A multi-material report may appear in multiple categories. Detected objects count individual boxes on completed images. Bottle and cup detections cannot establish material, mass or illegal activity. The dashboard displays processing counts and the latest stored processing time. No completed analysis means no model coverage.
- **Current priorities** use unresolved primary complaints regardless of submission date. HIGH plus CRITICAL including legacy URGENT gives the executive count. Unranked records stay separate. Missing factors count occurrences in latest eligible score snapshots. Unscored counts reports without such a snapshot. **Overrides** counts non-null administrator decisions recorded during the period, excluding restores and linked complaints.

### Bins and hotspots

- **Active bins** counts current ACTIVE inventory. Each bin contributes at most once to the fill bands and peak risk distribution. Missing readings count active bins without a compatible latest record. Operational readings must match capacity, area and current fill. A collection reset can supply recorded fill. Forecasts require a manual source, a reading after any collection, matching bin state and the latest prediction per reading and 24/48-hour horizon with a future target. Simulation targets are retained as historical scenarios. **High or critical bins** counts those whose highest eligible risk is HIGH or CRITICAL. Missing forecasts are counted separately. Daily history averages recorded fill per reading and counts collection resets by recording date, including historical readings from now inactive bins. The Random Forest was trained on simulated history. No field accuracy is claimed.
- **Hotspots** use the newest analysis created during the window for the exact scope. All wards requires an all-ward run. A ward filter requires that ward's run. Operational runs must be OBSERVED. Demo supports simulated runs and observed demo-ward clusters. Mixed membership, inconsistent source and members subsequently linked as duplicates invalidate the snapshot. A missing run is unavailable. An eligible empty run has zero clusters. **Active** means at least one unresolved member at analysis time. **High risk** includes HIGH and CRITICAL. Recurrence, seven, thirty and ninety day counts, risk, radius, active and resolved members are stored Phase 8 results. Check analysis age and its own period and EPS before use. DBSCAN describes history and cannot predict future incidents.

### Workers and routes

- **Active workers** counts worker profiles with active WORKER accounts. **Available** additionally requires AVAILABLE and no active route reservation. This is a staffing snapshot and does not check a proposed time slot. **Active tasks** counts all current ASSIGNED and IN_PROGRESS collection tasks. Worker and ward tables use ASSIGNED, IN_PROGRESS and COMPLETED tasks created in the period, excluding linked secondary targets. Assigned means all tasks in that cohort, pending means assigned minus completed. Completion percentage is 100 × completed / assigned. Mean duration in minutes averages valid start-to-completion intervals. Trends count completion events. Worker IDs replace names. Recycling pickups have a separate lifecycle.
- **Active vehicles** counts enabled vehicles including those currently in use. Ward attribution uses the assigned worker and excludes unassigned vehicles when filtering one ward. **Generated plans** counts saved runs created in the period, including drafts, cancelled runs and replans. Ward-specific metrics include only runs whose selected stops all belong to the ward. Cross-ward totals cannot be apportioned reliably. **Published routes** counts non-cancelled vehicle routes associated with these runs, including completed routes. **Completed routes** is the COMPLETED subset.
- Distances in km and estimated fleet minutes including service sum the generated plans by ROAD_NETWORK or HAVERSINE_ESTIMATE. Haversine lines are straight-line estimates. No field measures actual driving. Assigned and unassigned stops are optimization decisions across runs and can include replanned stops. Utilization is 100 × assigned kg / capacity of used vehicles, summed across vehicle-plan pairs. Unassigned reasons come from the solver.
- Phase 9 stores a baseline only for an identical nonempty served set. Reporting additionally requires a nonnegative baseline, a used vehicle and a consistent stored difference. Within each source, comparable reduction in km equals summed baseline minus summed optimized distance for those plans. Reduction percentage is 100 × difference / summed comparable baseline. A negative result means longer plans. Zero baseline has no percentage. No fuel or carbon estimate is inferred.

### Recycling and ward comparisons

Total requests counts managed listings created in the period. Scheduled means ASSIGNED. Pending verification means COLLECTED. Completed means COMPLETED. Completion rate is 100 × completed / all requests including cancellations and rejections. Verified kilograms sum each completed request once, with administrator and completion timestamp required. Category and ward rows use that cohort. Monthly totals use completion dates, so they can include requests from earlier periods. No join to photos or history multiplies weight. Ward tables combine separate groupings by ward ID, with current bin counts alongside period activity.

## Downloads, printing and tests

Apply filters before downloading. CSV queries the same service again at download time, so concurrent changes may be reflected. Rows include generation time, mode, dates, ward, section, table, row number, metric and value. Metric names carry units such as Kg, Km, Minutes, Hours and Pct. Fields are quoted, embedded quotes escaped and potentially executable text prefixed with an apostrophe. Exports omit personal names, contact details, addresses, photos, staff notes and precise coordinates. Use Print for the browser's print layout.

Back up MySQL, run `npm run db:migrate --prefix backend`, restart the existing services and visit /admin/analytics. No additional environment settings are required. Use the README isolated database and browser setup.

```bash
TEST_MYSQL=1 TEST_ANALYTICS=1 npm test --prefix backend
npm run build --prefix frontend
```

For Chrome add TEST_ANALYTICS=1 to the README browser command. The suite creates its own database, exercises both source modes with synthetic fixtures, checks SQL execution plans, verifies filtered calculations during AI failure and tests CSV authorization and escaping. Check print preview, keyboard access and a real authorized data sample before operational rollout.
