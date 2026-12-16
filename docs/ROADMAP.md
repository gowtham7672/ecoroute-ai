# Three-day development plan

Only Phase 1 is implemented. Later phases are proposed milestones.

## Day 1 — Foundation and reporting

1. Initialize the three applications, design system, public overview and live connectivity checks.
2. Design the MySQL schema and migrations for users, complaints, assignments and collections.
3. Add authentication and enforce CITIZEN, WORKER and ADMIN permissions in Express.
4. Build citizen reporting with validated photo uploads, location and complaint tracking.

## Day 2 — Intelligence and review

5. Integrate YOLO waste classification and object detection. Evaluate on labeled examples.
6. Flag suspected illegal dumping for human review and detect duplicate complaints using image similarity, distance and time.
7. Predict virtual bin overflow using Scikit-learn and clearly labeled simulated historical data.
8. Analyze and predict hotspots. Add explainable complaint priority scoring with visible contributing factors.

## Day 3 — Operations and delivery

9. Optimize garbage collection routes with Google OR-Tools and build worker assignment and completion flows.
10. Add the recycling marketplace and listing moderation.
11. Build the municipal analytics dashboard and role-specific views with accessible maps and charts.
12. Verify end-to-end workflows, privacy, accessibility, model evaluation and deployment readiness.
