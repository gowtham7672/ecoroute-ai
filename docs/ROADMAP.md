# Three-day development plan

Phases 1 through 9 are implemented. Later phases are proposed milestones.

## Day 1 — Foundation and reporting

1. Initialize the three applications, design system, public overview and live connectivity checks.
2. Build the MySQL schema, migrations, secure authentication, role checks, administration APIs and React session foundation.
3. Completed login, registration, role dashboards, profiles, administration, inventory and the demonstration bin map. Future screens display their planned capabilities.
4. Completed citizen reporting with validated photos, location and tracking, administrator verification and manual priority, virtual bin editing, worker task assignment, before/after evidence, collection weights, status history and role summaries.

## Day 2 — Intelligence and review

5. Implemented [YOLO waste detection, classification and suspected dumping review](AI-VISION.md). Labeled evaluation remains open.
6. Implemented [duplicate complaint detection and administrator review](DUPLICATES.md) using image similarity, distance and time.
7. Implemented [virtual bin overflow forecasts](OVERFLOW.md) using scikit-learn with explicitly simulated training and evaluation data.
8. Implemented [historical waste hotspots and explainable complaint priority](INTELLIGENCE.md) with DBSCAN, temporal comparisons and audited overrides.

## Day 3 — Operations and delivery

9. Implemented [capacitated collection routing](ROUTING.md) with OR-Tools, optional OSRM, administrator dispatch and worker task progress.
10. Add the recycling marketplace and listing moderation.
11. Build the municipal analytics dashboard and role-specific views with accessible maps and charts.
12. Verify end-to-end workflows, privacy, accessibility, model evaluation and deployment readiness. Correct unrealistic demo bin coordinates, including markers inside water bodies, and separate simulated bins from citizen-facing operational bins.
