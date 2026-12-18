import { flags, windowFor, num, rate, sum, group, trends } from "./shared.js";
export async function workers({ read, scope, period }) {
  const [staff] = await read(
    `SELECT COUNT(*) activeWorkers,COUNT(IF(p.availability_status='AVAILABLE' AND claim.run_id IS NULL,1,NULL)) availableWorkers FROM worker_profiles p JOIN users u ON u.id=p.user_id JOIN wards w ON w.id=p.ward_id LEFT JOIN route_claims claim ON claim.resource_key=CONCAT('W',p.id) WHERE ${flags} AND u.role='WORKER' AND u.is_active`,
    scope,
  );
  const base = ` FROM collection_tasks t LEFT JOIN complaints c ON c.id=t.complaint_id LEFT JOIN waste_bins b ON b.id=t.bin_id JOIN wards w ON w.id=COALESCE(c.ward_id,b.ward_id)
 WHERE COALESCE(b.is_demo,w.is_demo)=? AND (? IS NULL OR w.id=?) AND c.duplicate_of_id IS NULL AND t.status IN ('ASSIGNED','IN_PROGRESS','COMPLETED') AND `;
  const args = [...scope, ...period];
  const rows = await read(
    `SELECT t.worker_id workerId,w.id wardId,w.name ward,COUNT(*) assigned,COUNT(IF(t.status='COMPLETED',1,NULL)) completed,
 COUNT(IF(t.status='COMPLETED' AND t.completed_at>=t.started_at,1,NULL)) timed,
 SUM(IF(t.status='COMPLETED' AND t.completed_at>=t.started_at,TIMESTAMPDIFF(SECOND,t.started_at,t.completed_at),0)) seconds
 ${base}${windowFor("t.created_at")} GROUP BY t.worker_id,w.id ORDER BY t.worker_id`,
    args,
  );
  const summarize = (items) => {
    const assigned = sum(items, "assigned"),
      completed = sum(items, "completed"),
      timed = sum(items, "timed");
    return {
      assigned,
      completed,
      pending: assigned - completed,
      completionPct: rate(completed, assigned),
      meanMinutes: timed ? num(sum(items, "seconds") / 60 / timed) : null,
    };
  };
  const current = await read(
    `SELECT w.id wardId,COUNT(*) activeTasks ${base}t.status IN ('ASSIGNED','IN_PROGRESS') GROUP BY w.id`,
    scope,
  );
  const staffRows = await read(
    `SELECT p.id workerId FROM worker_profiles p JOIN users u ON u.id=p.user_id JOIN wards w ON w.id=p.ward_id WHERE ${flags} AND u.is_active AND u.role='WORKER'`,
    scope,
  );
  const performance = group(rows, "workerId", summarize);
  const seen = new Set(performance.map((r) => r.workerId));
  for (const r of staffRows)
    if (!seen.has(r.workerId)) performance.push({ ...r, ...summarize([]) });
  const completed = await read(
    `SELECT DATE_FORMAT(t.completed_at,'%Y-%m-%d') day,COUNT(*) collections ${base}${windowFor("t.completed_at")} AND t.status='COMPLETED' GROUP BY day`,
    args,
  );
  const { daily, monthly } = trends(completed, ["collections"], period);
  return {
    summary: {
      ...staff,
      ...summarize(rows),
      activeTasks: sum(current, "activeTasks"),
    },
    performance,
    wards: group(rows, "wardId", (a) => ({ ward: a[0].ward, ...summarize(a) })),
    daily,
    monthly,
  };
}
export async function recycling({ read, scope, period }) {
  const base = ` FROM recycling_listings l JOIN recycling_requests r ON r.municipal_listing=l.id JOIN wards w ON w.id=l.ward_id WHERE ${flags} AND `;
  const args = [...scope, ...period];
  const rows = await read(
    `SELECT w.id wardId,w.name ward,l.material_type material,r.status,COUNT(*) requests,
 SUM(IF(r.status='COMPLETED' AND r.verified_by IS NOT NULL AND r.completed_at IS NOT NULL,r.actual_kg,0)) verifiedKg
 ${base}${windowFor("l.created_at")} GROUP BY w.id,l.material_type,r.status`,
    args,
  );
  function summarize(items) {
    const requests = sum(items, "requests"),
      count = (status) =>
        sum(
          items.filter((r) => r.status === status),
          "requests",
        ),
      completed = count("COMPLETED");
    return {
      requests,
      completed,
      completionPct: rate(completed, requests),
      verifiedKg: completed ? num(sum(items, "verifiedKg")) : null,
      scheduled: count("ASSIGNED"),
      awaitingVerification: count("COLLECTED"),
    };
  }
  const monthly = await read(
    `SELECT DATE_FORMAT(r.completed_at,'%Y-%m') month,COUNT(*) completed,SUM(r.actual_kg) verifiedKg ${base}${windowFor("r.completed_at")} AND r.status='COMPLETED' AND r.verified_by IS NOT NULL GROUP BY month ORDER BY month`,
    args,
  );
  return {
    summary: summarize(rows),
    materials: group(rows, "material", summarize),
    wards: group(rows, "wardId", (a) => ({ ward: a[0].ward, ...summarize(a) })),
    monthly: monthly.map((r) => ({ ...r, verifiedKg: num(r.verifiedKg) })),
  };
}
export async function hotspots({ read, ward, demo, period, now }) {
  const [run] = await read(
    `SELECT h.id,h.created_at analyzedAt,h.started_at periodStart,h.ended_at periodEnd,h.eps_metres epsMetres,h.min_samples minimumSamples,h.analyzed_count reports,h.noise_count noise,h.ward_id wardId
 FROM hotspot_runs h WHERE ${windowFor("h.created_at")} AND (h.ward_id <=> ?)
 AND (h.data_source=? OR (? AND h.data_source='OBSERVED' AND (h.ward_id IN (SELECT id FROM wards WHERE is_demo=1) OR (h.ward_id IS NULL AND EXISTS (SELECT 1 FROM waste_hotspots e WHERE e.run_id=h.id)))))
 AND (h.ward_id IS NULL OR h.ward_id IN (SELECT id FROM wards WHERE is_demo=?)) AND NOT EXISTS (SELECT 1 FROM waste_hotspots x JOIN hotspot_members m ON m.hotspot_id=x.id JOIN complaints c ON c.id=m.complaint_id JOIN wards w ON w.id=c.ward_id WHERE x.run_id=h.id AND (w.is_demo<>? OR c.duplicate_of_id IS NOT NULL OR CAST(x.data_source AS BINARY)<>CAST(h.data_source AS BINARY)))
 ORDER BY h.created_at DESC,h.id DESC`,
    [...period, ward, demo ? "SIMULATED" : "OBSERVED", demo, demo, demo],
    true,
  );
  if (!run)
    return {
      summary: {
        identified: null,
        activeHotspots: null,
        highRisk: null,
        recurring: null,
      },
      analysis: [],
      clusters: [],
    };
  const rows = await read(
    "SELECT cluster_identifier cluster,risk_level risk,complaint_count reports,latitude,longitude,radius_m radiusM,properties FROM waste_hotspots WHERE run_id=? ORDER BY risk_score DESC",
    [run.id],
  );
  const clusters = rows.map(({ properties: p, ...r }) => ({
    ...r,
    latitude: +r.latitude,
    longitude: +r.longitude,
    radiusM: +r.radiusM,
    active: p.active,
    resolved: p.resolved,
    last7: p.days7,
    last30: p.days30,
    last90: p.days90,
    recurring: p.recurring,
    trend: p.trend,
  }));
  return {
    summary: {
      identified: rows.length,
      activeHotspots: clusters.filter((r) => r.active > 0).length,
      highRisk: clusters.filter((r) => ["HIGH", "CRITICAL"].includes(r.risk))
        .length,
      recurring: clusters.filter((r) => r.recurring).length,
      activeReports: sum(clusters, "active"),
      resolvedReports: sum(clusters, "resolved"),
    },
    analysis: [{ ...run, ageHours: num((now - run.analyzedAt) / 3600000) }],
    clusters,
  };
}
