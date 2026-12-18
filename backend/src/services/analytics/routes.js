import { group, rate, num, sum, windowFor } from "./shared.js";
export async function routes({ read, period, scope, ward }) {
  const [fleet] = await read(
    `SELECT COUNT(*) activeVehicles FROM vehicles v LEFT JOIN worker_profiles p ON p.id=v.assigned_worker_id WHERE v.is_active AND v.is_demo=? AND (? IS NULL OR p.ward_id=?)`,
    scope,
  );
  // Never apportion a multi-ward route or an all-fleet comparison by stop count.
  const where = ` WHERE a.is_demo=? AND ${windowFor("a.created_at")}
 AND (? IS NULL OR (JSON_LENGTH(a.parameters,'$.stops')>0 AND NOT EXISTS
 (SELECT 1 FROM JSON_TABLE(a.parameters,'$.stops[*]' COLUMNS(wardId INT PATH '$.wardId')) t WHERE t.wardId IS NULL OR t.wardId<>?)))`;
  const args = [scope[0], ...period, ward, ward];
  const plans = await read(
    `SELECT a.id plan,a.status,a.result->>'$.source' source,
 a.result->'$.metres' metres,a.result->'$.durationSeconds' seconds,a.result->'$.baselineMetres' baseline,a.result->'$.savedMetres' saved,
 a.result->'$.routes[*].vehicleId' vehicles,a.result->'$.routes[*].kg' loads,a.result->'$.routes[*].keys' stops,
 a.result->'$.unassigned[*].reason' reasons,a.parameters->'$.vehicles[*].id' ids,a.parameters->'$.vehicles[*].capacity' capacities
 FROM route_runs a ${where} ORDER BY a.id`,
    args,
  );
  const published = await read(
    `SELECT r.status,COUNT(*) routes FROM collection_routes r JOIN route_runs a ON r.run_id=a.id ${where} AND r.status<>'CANCELLED' GROUP BY r.status`,
    args,
  );
  const reasons = new Map(),
    vehicles = [];
  for (const p of plans) {
    for (const reason of p.reasons ?? [])
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    for (const [i, vehicleId] of (p.vehicles ?? []).entries()) {
      const capacityKg = p.capacities[p.ids.indexOf(vehicleId)],
        loadKg = p.loads[i];
      vehicles.push({
        plan: p.plan,
        vehicleId,
        capacityKg,
        loadKg,
        utilizationPct: rate(loadKg, capacityKg),
      });
    }
  }
  const distances = group(plans, "source", (items) => {
    const valid = items.filter(
      (p) =>
        Number.isFinite(p.baseline) &&
        p.baseline >= 0 &&
        Number.isFinite(p.metres) &&
        p.saved === p.baseline - p.metres &&
        p.vehicles?.length,
    );
    const b = sum(valid, "baseline"),
      m = sum(valid, "metres");
    return {
      plans: items.length,
      plannedKm: num(sum(items, "metres") / 1000),
      estimatedMinutes: num(sum(items, "seconds") / 60),
      comparable: valid.length,
      baselineKm: valid.length ? num(b / 1000) : null,
      comparableKm: valid.length ? num(m / 1000) : null,
      reductionKm: valid.length ? num((b - m) / 1000) : null,
      reductionPct: rate(b - m, b),
    };
  });
  return {
    summary: {
      ...fleet,
      plans: plans.length,
      publishedRoutes: sum(published, "routes"),
      completedRoutes:
        published.find((r) => r.status === "COMPLETED")?.routes ?? 0,
      assignedStops: plans.reduce(
        (n, p) => n + (p.stops?.flat().length ?? 0),
        0,
      ),
      unassignedStops: [...reasons.values()].reduce((a, b) => a + b, 0),
      utilizationPct: rate(
        sum(vehicles, "loadKg"),
        sum(vehicles, "capacityKg"),
      ),
    },
    distances,
    vehicles,
    unassigned: [...reasons].map(([reason, stops]) => ({ reason, stops })),
    statuses: group(plans, "status", (items) => ({ plans: items.length })),
  };
}
