import { query } from "./database.js";
import { one, audit } from "./collections.js";
import { id } from "../validators/auth.js";
import { filters } from "../validators/recycling.js";

const base = ` FROM recycling_listings l JOIN recycling_requests r ON r.municipal_listing=l.id JOIN wards w ON w.id=l.ward_id LEFT JOIN worker_profiles p ON p.id=r.assigned_worker_id`;
const summary = `l.id,l.title,l.material_type material,l.quantity_kg estimatedKg,l.ward_id wardId,w.name ward,l.status,l.created_at createdAt,DATE_FORMAT(l.preferred_date,'%Y-%m-%d') preferredDate,r.scheduled_at scheduledAt,r.completed_at completedAt,IF(r.status='COMPLETED',r.actual_kg,NULL) verifiedKg`;
function scope(user) {
  if (user.role === "ADMIN") return ["1", []];
  if (user.role === "WORKER")
    return [
      "p.user_id=? AND r.status IN ('ASSIGNED','IN_PROGRESS','COLLECTED')",
      [user.id],
    ];
  return ["l.citizen_id=?", [user.id]];
}
export async function record(req, db) {
  const [where, args] = scope(req.user);
  const row = await one(
    `SELECT ${summary},l.description,l.address,l.latitude,l.longitude,r.collected_at collectedAt,r.decision_reason reason,
 r.assigned_worker_id workerId,r.actual_kg actualKg,r.material_condition materialCondition,r.problem,r.started_at startedAt,r.reviewed_at reviewedAt${base} WHERE l.id=? AND ${where}${db ? " FOR UPDATE" : ""}`,
    [id.parse(req.params.id), ...args],
    db,
  );
  if (req.user.role === "CITIZEN")
    for (const k of ["workerId", "problem", "actualKg", "materialCondition"])
      delete row[k];
  return row;
}
export async function list(req) {
  const [where, args] = scope(req.user);
  const fields = {
    material: "l.material_type",
    wardId: "l.ward_id",
    date: "l.preferred_date",
    status: "l.status",
  };
  const conditions = [where];
  const { page, limit, ...criteria } = filters.parse(req.query);
  for (const [key, value] of Object.entries(criteria)) {
    conditions.push(
      key === "search" ? "LOCATE(?,l.title)>0" : fields[key] + "=?",
    );
    args.push(value);
  }
  return query(
    "SELECT " +
      summary +
      (req.user.role === "ADMIN" ? ",r.problem" : "") +
      base +
      " WHERE " +
      conditions.join(" AND ") +
      (req.user.role === "WORKER"
        ? " ORDER BY r.scheduled_at,l.id"
        : " ORDER BY l.id DESC") +
      (page || limit ? " LIMIT ? OFFSET ?" : ""),
    page || limit
      ? [
          ...args,
          String(limit ?? 20),
          String(((page ?? 1) - 1) * (limit ?? 20)),
        ]
      : args,
  );
}
export async function stats(user, db) {
  const [where, args] = scope(user);
  const from = base + " WHERE " + where;
  const verified =
    "COALESCE(SUM(IF(r.status='COMPLETED',r.actual_kg,0)),0) verifiedKg";
  const totals = await one(
    `SELECT COUNT(*) total,COUNT(IF(r.status='PENDING',1,NULL)) pending,
 COUNT(IF(r.status='ASSIGNED',1,NULL)) scheduled,COUNT(IF(r.status='COLLECTED',1,NULL)) awaitingVerification,
 COUNT(IF(r.status IN ('APPROVED','ASSIGNED','IN_PROGRESS'),1,NULL)) pendingPickups,
 COUNT(IF(r.status='COMPLETED',1,NULL)) completed,${verified}${from}`,
    args,
    db,
  );
  const categories = await query(
    `SELECT l.material_type material,COUNT(*) requests,${verified}${from} GROUP BY l.material_type ORDER BY requests DESC`,
    args,
    db,
  );
  const monthly = await query(
    `SELECT DATE_FORMAT(r.completed_at,'%Y-%m') month,COUNT(*) completed,SUM(r.actual_kg) verifiedKg${from} AND r.status='COMPLETED' GROUP BY month ORDER BY month`,
    args,
    db,
  );
  return {
    ...totals,
    completionRate: totals.total
      ? +((100 * totals.completed) / totals.total).toFixed(2)
      : null,
    categories,
    monthly,
  };
}
export async function log(db, key, actor, event, status, notes = null) {
  await query(
    "INSERT INTO recycling_history(listing_id,actor_id,event,status,notes) VALUES(?,?,?,?,?)",
    [key, actor, event, status, notes],
    db,
  );
  await audit(db, actor, "RECYCLE_" + event, "recycling_listings", key);
}
export async function store(db, key, actor, kind, files) {
  for (const file of files)
    await query(
      "INSERT INTO recycling_photos(listing_id,uploaded_by,kind,storage_path,size_bytes,width,height) VALUES(?,?,?,?,?,?,?)",
      [key, actor, kind, ...file],
      db,
    );
}
