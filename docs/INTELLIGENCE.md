# Phase 8 · Hotspots and priority

## Setup

From an existing Phase 7 checkout, back up MySQL and run `npm run db:migrate --prefix backend`. Restart the three services using the README. Retain the existing AI_SERVICE_URL and matching AI_SERVICE_TOKEN values. Optional backend/.env settings are shown below. Restart Express after editing. No new model or package is required.

```dotenv
HOTSPOT_EPS_M=250
HOTSPOT_MIN_SAMPLES=3
HOTSPOT_DAYS=30
IMPORTANCE_HOSPITAL=100
IMPORTANCE_SCHOOL=90
IMPORTANCE_MARKET=75
IMPORTANCE_RESIDENTIAL=50
IMPORTANCE_PUBLIC_ROAD=65
IMPORTANCE_PUBLIC_SPACE=60
```

## Historical analysis

DBSCAN groups OPEN, VERIFIED, ASSIGNED, IN_PROGRESS and RESOLVED primary complaints. Only the primary of a confirmed duplicate pair counts. The ward filter runs before clustering. Express omits invalid coordinates and sends no images, names, street addresses or descriptions. Treat coordinates and IDs as private.

FastAPI converts latitude and longitude to radians. The Haversine neighborhood is EPS in metres divided by 6,371,000. A core point needs at least the minimum sample count including itself. Density-connected groups can span more than EPS. Isolated points are noise. Empty or sparse input yields no clusters. The map circle extends from the spherical mean to the farthest member. It illustrates extent and may include unrelated locations. Identifiers such as H1 are local to one run.

The selected interval includes the start and excludes the end. Rolling 7, 30 and 90 day counts use the same end. For shorter runs an older eligible report within EPS of a core point contributes to its nearest core's group for temporal context only. Compare the latest seven days to the preceding seven for increasing, decreasing or stable activity. Recurring means activity in at least two distinct seven-day buckets counting back from the end over 90 days. Status and duplicate exclusions reflect the current database at analysis time. Report frequency depends on participation and location quality. DBSCAN describes historical density and cannot predict future incidents.

Hotspot score = 40 × min(reports / 10, 1) + 30 × min(last seven days / 3, 1) + 30 × min(active reports / 5, 1). Reports and active counts use selected members. Known kg totals prefer completed collection records, then estimates. The count of estimates is separate. Unknown quantities stay absent. Both scores use two decimals and the same thresholds.

| Score | Level |
|---|---|
| Below 40 | LOW |
| 40 to under 60 | MEDIUM |
| 60 to under 80 | HIGH |
| 80 to 100 | CRITICAL |

## Priority

Express scores active primary complaints on request. These are policy defaults for triage, without measured predictive accuracy.

| Factor | Weight | Normalized value |
|---|---:|---|
| Quantity | 25% | Documented administrator estimate in kg capped at 100. Photo counts never imply weight. |
| Overflow | 30% | Highest unexpired 24 or 48 hour forecast fill percentage for eligible active non-demo bins in the same ward within 250 m. |
| Frequency | 15% | 20 points per other eligible primary report within 250 m over 30 days, capped at 100. |
| Location | 20% | Configured importance from 0 through 100. Street maps to public road. Residential and public space map directly. Other types need explicit input. |
| Waiting | 10% | Elapsed hours since submission divided by 72, capped at one, multiplied by 100. |

Overflow uses Phase 7 predictions linked to the latest manual reading matching current capacity, area and fill with no later collection. Model training was simulated. Simulated readings and demo bins are excluded. A forecast fill percentage is a proxy for risk, not a probability. No hospital, market or school is inferred from coordinates. Enter only supported categories and avoid personal information in notes.

Score = sum(value × weight) / sum(available weights). With complete data the denominator is 100. Missing factors are listed and weights rescaled. A measured zero counts. No available factors would mean no score. Coverage is the sum of available weights, not statistical confidence. Compare incomplete scores with care. Recalculate after changing inputs, reviewing duplicates or obtaining new forecasts. Batch calculation scans nearby reports and bins for each active complaint in one transaction. Large deployments should measure runtime and lock duration before broad use.

The displayed level follows the latest administrator decision until restored, even after recalculation. Existing manual levels are preserved on first calculation. Default assignment levels can be replaced. Active tasks follow the effective level. Existing URGENT is ranked alongside CRITICAL. Completed tasks and status history remain unchanged. Test runs use SIMULATED provenance. OBSERVED identifies application reports and can include documented estimates. No demo complaint data is generated in the development database.

## HTTP API

All paths below start with /api/admin and require an administrator JWT. Successful responses wrap data in the standard success envelope.

| Method and path | Inputs and result |
|---|---|
| POST /hotspots/analyze | JSON {} uses defaults. Optional wardId, epsMetres (1–5000), minSamples (2–100), days (1–90) or paired from and to as inclusive UTC YYYY-MM-DD dates through today. Today ends at the current cutoff. Returns defaults, run and clusters. |
| GET /hotspots/latest | Optional wardId and risk filter the most recent snapshot. Generate again to change the date window or regroup within a ward. |
| GET /hotspots/:id/complaints | Use the persisted cluster ID. Returns member numbers, titles, wards, dates and current statuses. |
| GET /priorities | Optional high=true. Returns importance and rows with effective priority, coordinates, score, latest breakdown and override information, ordered by level, score, then age. |
| POST /priorities/:id/calculate | {} reuses recorded inputs. Optional kg (positive, three decimal places), note (required for new weight) and category (importance key without prefix). Null clears an estimate or category. |
| POST /priorities/recalculate | {} recalculates all active primary complaints. Returns count. |
| PATCH /priorities/:id/override | Send level and a nonblank reason up to 500 characters. Null level restores the last calculated level. The older PATCH /complaints/:id/priority requires priority and reason. |

Internal FastAPI endpoints require service Bearer authentication. GET /api/v1/hotspots/health reports version and limit. POST /api/v1/hotspots/analyze accepts timezone-aware start and end, optional epsMetres and minSamples, and up to 2,000 complaints including 90-day context. Each needs positive id and wardId, latitude, longitude, at and status. Optional fields are duplicate, kg and estimated. Returns version, analyzed, noise and clusters with member IDs. Swagger shows the full schema. Express rejects oversized runs with 422. Select a smaller ward. Internal failure returns 503 without replacing the last successful snapshot. Complaint management and priority calculations remain available.

## Isolated checks

Run `TEST_MYSQL=1 TEST_HOTSPOTS=1 npm test --prefix backend` with FastAPI running and the Phase 7 forecast artifact installed. Use the README browser setup with TEST_HOTSPOTS=1 for the Chrome workflow. Tests create and remove a randomly named database. For hands-on testing use a separate development database with test accounts.

1. Submit three different photos within 100 m of one another and another report over 1 km away. Confirm the first three remain separate primary reports.
2. As admin open /admin/hotspots. Generate 30 days. Check the group, noise, member links, counts, map circle and chart. Test a different ward, an earlier empty period and a risk filter.
3. Open /admin/priorities. Recalculate, select a report, document an estimate and select a known location. Compare the displayed calculation with the table above. Test with and without a matching non-demo bin forecast.
4. Apply CRITICAL with a reason, filter high priorities and recalculate. Verify the manual level persists. Restore with a reason and check the active task. Confirm a citizen cannot open either page.
5. Stop the test AI process and try generating again. Verify the prior run remains, the priority queue still calculates and complaint tracking works. Restart FastAPI.
