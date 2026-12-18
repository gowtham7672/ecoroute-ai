import { flags, windowFor, num, rate, trends } from "./shared.js";
export async function complaints({ read, scope, period, demo }) {
  const base = " FROM complaints c JOIN wards w ON w.id=c.ward_id ";
  const where = " WHERE " + flags + " AND " + windowFor("c.created_at");
  const primary = where + " AND c.duplicate_of_id IS NULL";
  const args = [...scope, ...period];
  const [counts] = await read(
    `SELECT COUNT(*) submissions,COUNT(c.duplicate_of_id) duplicates,
 COUNT(IF(c.duplicate_of_id IS NULL AND c.status='RESOLVED',1,NULL)) resolved,
 COUNT(IF(c.duplicate_of_id IS NULL AND c.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS'),1,NULL)) pending${base}${where}`,
    args,
  );
  const total = counts.submissions - counts.duplicates;
  const [times] = await read(
    `WITH durations AS (SELECT TIMESTAMPDIFF(SECOND,c.created_at,c.resolved_at)/3600 h ${base}${primary} AND c.status='RESOLVED' AND c.resolved_at>=c.created_at),
 ranked AS (SELECT h,ROW_NUMBER() OVER(ORDER BY h) pos,COUNT(*) OVER() n FROM durations)
 SELECT AVG(h) meanHours,AVG(IF(pos BETWEEN FLOOR((n+1)/2) AND FLOOR((n+2)/2),h,NULL)) medianHours FROM ranked`,
    args,
  );
  const daily = await read(
    `SELECT DATE_FORMAT(c.created_at,'%Y-%m-%d') day,COUNT(*) reports ${base}${primary} GROUP BY day`,
    args,
  );
  const resolved = await read(
    `SELECT DATE_FORMAT(c.resolved_at,'%Y-%m-%d') day,COUNT(*) resolutions ${base} WHERE ${flags} AND ${windowFor("c.resolved_at")} AND c.duplicate_of_id IS NULL AND c.status='RESOLVED' GROUP BY day`,
    args,
  );
  const statuses = await read(
    "SELECT c.status,COUNT(*) reports" + base + primary + " GROUP BY c.status",
    args,
  );
  const wards = await read(
    "SELECT w.id wardId,w.name ward,COUNT(*) reports,COUNT(IF(c.status='RESOLVED',1,NULL)) resolved" +
      base +
      primary +
      " GROUP BY w.id",
    args,
  );
  const age = await read(
    `SELECT CASE WHEN c.created_at>UTC_TIMESTAMP()-INTERVAL 1 DAY THEN '<1 day' WHEN c.created_at>UTC_TIMESTAMP()-INTERVAL 7 DAY THEN '1–6 days' WHEN c.created_at>UTC_TIMESTAMP()-INTERVAL 30 DAY THEN '7–29 days' ELSE '30+ days' END age,COUNT(*) pending ${base}${primary} AND c.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS') GROUP BY age`,
    args,
  );
  const reviews = await read(
    `SELECT d.verification_status decision,COUNT(*) pairs FROM duplicate_matches d JOIN complaints c ON c.id=d.complaint_id JOIN wards w ON w.id=c.ward_id WHERE ${flags} AND ${windowFor("d.created_at")} GROUP BY decision`,
    args,
  );
  const images = base + " JOIN complaint_images i ON i.complaint_id=c.id ";
  const [vision] = await read(
    `SELECT COUNT(IF(i.ai_status='COMPLETED',1,NULL)) analyzedPhotos,COUNT(IF(i.ai_status='FAILED',1,NULL)) failedPhotos,
 COUNT(DISTINCT IF(i.ai_status='COMPLETED' AND i.assessment->>'$.suspected_dumping'='true',c.id,NULL)) suspected,
 COUNT(DISTINCT IF(i.dumping_confirmed=1,c.id,NULL)) confirmed,MAX(i.ai_processed) lastAnalysis ${images}${primary}`,
    args,
  );
  const objects = await read(
    "SELECT d.detected_class objectLabel,COUNT(*) detections" +
      images +
      " JOIN ai_detections d ON d.complaint_image_id=i.id " +
      primary +
      " AND i.ai_status='COMPLETED' GROUP BY objectLabel",
    args,
  );
  const materials = await read(
    "SELECT i.verified_material material,COUNT(DISTINCT c.id) reports" +
      images +
      primary +
      " AND i.verified_material IS NOT NULL GROUP BY material",
    args,
  );
  const active =
    " WHERE " +
    flags +
    " AND c.duplicate_of_id IS NULL AND c.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS')";
  const latest =
    base +
    " LEFT JOIN priority_scores s ON s.id=(SELECT MAX(id) FROM priority_scores WHERE complaint_id=c.id)";
  const priorities = await read(
    `SELECT IF(NOT ? AND s.breakdown->>'$.dataSource'='SIMULATED','UNRANKED',COALESCE(c.priority_level,'UNRANKED')) priority,COUNT(*) reports ${latest}${active} GROUP BY priority`,
    [demo, ...scope],
  );
  const [missing] = await read(
    `SELECT COUNT(IF(s.id IS NULL,1,NULL)) unscored,${["quantity", "overflow", "frequency", "location", "waiting"].map((k) => "COUNT(IF(JSON_CONTAINS(s.breakdown,JSON_QUOTE('" + k + "'),'$.missing'),1,NULL)) " + k).join(",")}
 ${latest} AND (? OR COALESCE(s.breakdown->>'$.dataSource','OBSERVED')<>'SIMULATED') ${active}`,
    [demo, ...scope],
  );
  const [overrides] = await read(
    `SELECT COUNT(o.level) overrides ${base} JOIN priority_overrides o ON o.complaint_id=c.id WHERE ${flags} AND c.duplicate_of_id IS NULL AND ${windowFor("o.created_at")}`,
    args,
  );
  const critical = priorities
    .filter((p) => ["CRITICAL", "URGENT"].includes(p.priority))
    .reduce((n, r) => n + r.reports, 0);
  return {
    summary: {
      ...counts,
      total,
      resolutionPct: rate(counts.resolved, total),
      meanHours: num(times.meanHours),
      medianHours: num(times.medianHours),
      ...vision,
      ...overrides,
      critical,
      highOrCritical:
        critical +
        (priorities.find((p) => p.priority === "HIGH")?.reports ?? 0),
    },
    ...trends(
      [...daily, ...resolved].map((r) => ({
        reports: 0,
        resolutions: 0,
        ...r,
      })),
      ["reports", "resolutions"],
      period,
    ),
    statuses,
    wards,
    age,
    reviews,
    objects,
    materials,
    priorities,
    missingFactors: [missing],
  };
}
