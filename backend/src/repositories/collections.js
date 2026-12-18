import { env } from "../config/env.js";
import { query } from "./database.js";
import { fail } from "../middleware/auth.js";
import { id } from "../validators/auth.js";
import * as schema from "../validators/collections.js";
export async function one(sql, args, db) {
  const [row] = await query(sql, args, db);
  if (!row) fail(404, "Record unavailable");
  return row;
}
export function requireState(
  valid,
  reason = "This action is unavailable in the current state",
) {
  if (!valid) fail(409, reason);
}
export const audit = (db, user, action, type, key) =>
  query(
    "INSERT INTO audit_logs(user_id,action,entity_type,entity_id) VALUES(?,?,?,?)",
    [user, action, type, key],
    db,
  );
export const history = (db, kind, key, prev, next, user) =>
  query(
    "INSERT INTO " +
      kind +
      "_status_history(" +
      kind +
      "_id,previous_status,new_status,changed_by) VALUES(?,?,?,?)",
    [key, prev, next, user],
    db,
  );
export const timeline = (kind, key) =>
  query(
    "SELECT previous_status previousStatus,new_status status,created_at createdAt FROM " +
      kind +
      "_status_history WHERE " +
      kind +
      "_id=? ORDER BY id",
    [key],
  );
// Follow collection progress without giving a linked reporter access to
// the primary complaint, the worker or another citizen's private photos.
export async function syncLinked(db, key, next, user) {
  if (!["ASSIGNED", "IN_PROGRESS", "RESOLVED"].includes(next)) return;
  await query(
    `INSERT INTO complaint_status_history(complaint_id,previous_status,new_status,changed_by,notes)
    SELECT id,status,?,?,'Linked collection' FROM complaints WHERE duplicate_of_id=? AND status<>?`,
    [next, user, key, next],
    db,
  );
  await query(
    `UPDATE complaints SET status=?,resolved_at=IF(?='RESOLVED',UTC_TIMESTAMP(),resolved_at)
    WHERE duplicate_of_id=? AND status<>?`,
    [next, next, key, next],
    db,
  );
}
export async function transition(db, key, prev, next, user) {
  const result = await query(
    "UPDATE complaints SET status=?,resolved_at=IF(?='RESOLVED',UTC_TIMESTAMP(),resolved_at) WHERE id=? AND status=?",
    [next, next, key, prev],
    db,
  );
  requireState(result.affectedRows === 1);
  await history(db, "complaint", key, prev, next, user);
  await syncLinked(db, key, next, user);
}
const reportSql = `SELECT c.id,(SELECT status FROM complaints WHERE id=c.duplicate_of_id) linkedStatus,c.complaint_number number,c.title,c.address,c.latitude,c.longitude,c.location_type locationType,c.ward_id wardId,w.name ward,c.status,c.priority_level priority,c.created_at createdAt,c.updated_at updatedAt,c.resolved_at resolvedAt,c.verified_at verifiedAt,
(SELECT MIN(id) FROM complaint_images WHERE complaint_id=c.id) thumbnailId,
(SELECT MIN(id) FROM collection_tasks WHERE complaint_id=c.id AND status<>'CANCELLED') taskId,
c.description,c.rejection_reason rejectionReason FROM complaints c JOIN wards w ON w.id=c.ward_id`;
const taskSql = `SELECT t.id,t.task_number number,t.status,t.priority_level priority,t.scheduled_at scheduledAt,t.started_at startedAt,t.completed_at completedAt,t.collected_waste_kg collectedWasteKg,t.complaint_id complaintId,t.bin_id binId,
COALESCE(c.complaint_number,b.bin_code) reference,COALESCE(c.title,b.name) title,COALESCE(c.latitude,b.latitude) latitude,COALESCE(c.longitude,b.longitude) longitude,c.address,w.name ward,b.is_demo isDemo,
(SELECT MIN(id) FROM task_evidence WHERE task_id=t.id AND evidence_type='BEFORE') beforeId,
(SELECT MIN(id) FROM task_evidence WHERE task_id=t.id AND evidence_type='AFTER') afterId,
u.full_name worker,t.notes FROM collection_tasks t JOIN worker_profiles p ON p.id=t.worker_id JOIN users u ON u.id=p.user_id LEFT JOIN complaints c ON c.id=t.complaint_id LEFT JOIN waste_bins b ON b.id=t.bin_id JOIN wards w ON w.id=COALESCE(c.ward_id,b.ward_id)`;
// Every list and detail lookup starts with the same role scope.
export function records(req, task = false, detail = false) {
  const { user } = req;
  const clauses = ["1"],
    args = [];
  const add = (sql, ...values) => {
    clauses.push(sql);
    args.push(...values);
  };
  if (user.role === "CITIZEN") {
    if (task) fail(403, "Forbidden");
    add("c.citizen_id=?", user.id);
  }
  if (user.role === "WORKER")
    add(
      task
        ? "p.user_id=?"
        : "EXISTS (SELECT 1 FROM collection_tasks a JOIN worker_profiles ap ON ap.id=a.worker_id WHERE a.complaint_id=c.id AND ap.user_id=?)",
      user.id,
    );
  const base = task ? taskSql : reportSql;
  const alias = task ? "t." : "c.";
  const sql = () => base + " WHERE " + clauses.join(" AND ");
  if (detail) {
    add(alias + "id=?", id.parse(req.params.id));
    return one(sql(), args);
  }
  const {
    status,
    priority,
    wardId,
    date,
    search,
    page,
    limit,
    sort,
    evidence,
  } = (task ? schema.tasks : schema.reports).parse(req.query);
  const when = task ? "t.scheduled_at" : "c.created_at";
  if (status) add(alias + "status=?", status);
  if (priority) add(alias + "priority_level=?", priority);
  if (wardId) add("w.id=?", wardId);
  if (date)
    add(
      when + " >= ? AND " + when + " < DATE_ADD(?,INTERVAL 1 DAY)",
      date,
      date,
    );
  if (search)
    add(
      task
        ? "LOCATE(?,CONCAT_WS(' ',t.task_number,c.complaint_number,b.bin_code,u.full_name,c.title,b.name))>0"
        : "LOCATE(?,CONCAT_WS(' ',c.complaint_number,c.title))>0",
      search,
    );
  if (evidence)
    add("EXISTS (SELECT 1 FROM task_evidence e WHERE e.task_id=t.id)");
  const direction = sort === "asc" ? " ASC" : " DESC";
  return query(
    sql() +
      " ORDER BY " +
      when +
      direction +
      "," +
      alias +
      "id" +
      direction +
      " LIMIT ? OFFSET ?",
    [...args, String(limit), String((page - 1) * limit)],
  );
}
export async function evidenceAllowed(req) {
  const key = id.parse(req.params.id);
  if (req.user.role === "CITIZEN")
    await one(
      "SELECT t.id FROM collection_tasks t JOIN complaints c ON c.id=t.complaint_id WHERE t.id=? AND c.citizen_id=? AND t.status='COMPLETED'",
      [key, req.user.id],
    );
  else await records(req, true, true);
  return key;
}

export async function pickupWorker(
  db,
  workerId,
  wardId,
  date,
  recycling = false,
) {
  const person = await one(
    `SELECT p.ward_id,p.availability_status,u.is_active FROM worker_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=? AND u.role='WORKER' FOR UPDATE`,
    [workerId],
    db,
  );
  requireState(
    person.is_active &&
      person.availability_status === "AVAILABLE" &&
      person.ward_id === wardId,
    "Choose an available worker in the same ward.",
  );

  // The locked worker serializes concurrent scheduling. MySQL stores UTC seconds.
  // Equal-length half-open slots allow adjacent bookings at exactly the boundary.
  const start = Math.floor(+date / 1000) * 1000;
  const slot =
    (env.PICKUP_DURATION_MINUTES + env.PICKUP_BUFFER_MINUTES) * 60000;
  const args = [workerId, new Date(start - slot), new Date(start + slot)];
  const scheduled = await query(
    "SELECT id FROM recycling_requests WHERE municipal=1 AND assigned_worker_id=? AND status IN ('ASSIGNED','IN_PROGRESS') AND scheduled_at>? AND scheduled_at<? FOR UPDATE",
    args,
    db,
  );
  const other =
    recycling &&
    (await query(
      "SELECT id FROM collection_tasks WHERE worker_id=? AND status IN ('ASSIGNED','IN_PROGRESS') AND scheduled_at>? AND scheduled_at<? FOR UPDATE",
      args,
      db,
    ));
  requireState(
    !scheduled.length && !other?.length,
    "Worker booking overlaps the pickup or its scheduling buffer.",
  );
  return new Date(start);
}
