import { snapshot } from "../repositories/readings.js";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authorize } from "../middleware/auth.js";
import { upload, withPhotos, photo } from "../middleware/photos.js";
import { id } from "../validators/auth.js";
import { assignment, completion } from "../validators/collections.js";
import { transaction, query } from "../repositories/database.js";
import {
  one,
  records,
  history,
  timeline,
  transition,
  audit,
  requireState,
  evidenceAllowed,
} from "../repositories/collections.js";

export const tasks = Router();
const admin = authorize("ADMIN"),
  worker = authorize("WORKER");
const send = (res, data) => res.json({ success: true, data });
async function detail(req, res) {
  const row = await records(req, true, true);
  row.history = await timeline("task", row.id);
  if (row.complaintId)
    row.images = await query(
      "SELECT id FROM complaint_images WHERE complaint_id=?",
      [row.complaintId],
    );
  send(res, row);
}
for (const [prefix, guard] of [
  ["/worker/tasks", worker],
  ["/admin/tasks", admin],
]) {
  tasks.get(prefix, guard, async (req, res) =>
    send(res, await records(req, true)),
  );
  tasks.get(prefix + "/:id", guard, detail);
}
tasks.get("/worker/tasks/:id/history", worker, async (req, res) =>
  send(res, await timeline("task", (await records(req, true, true)).id)),
);
tasks.get("/tasks/:id/evidence/:imageId", async (req, res) => {
  const key = await evidenceAllowed(req);
  await photo(
    res,
    await one(
      "SELECT storage_path FROM task_evidence WHERE task_id=? AND id=?",
      [key, id.parse(req.params.imageId)],
    ),
  );
});
tasks.get("/admin/eligible-workers", admin, async (req, res) =>
  send(
    res,
    await query(
      `SELECT p.id,u.full_name fullName,p.employee_code employeeCode,w.name ward,p.availability_status availability FROM worker_profiles p JOIN users u ON u.id=p.user_id JOIN wards w ON w.id=p.ward_id WHERE p.ward_id=? AND p.availability_status='AVAILABLE' AND u.role='WORKER' AND u.is_active=1 ORDER BY u.full_name`,
      [id.parse(req.query.wardId)],
    ),
  ),
);
tasks.post("/admin/tasks", admin, async (req, res) => {
  const v = assignment.parse(req.body);
  const actor = req.user.id;
  req.params.id = await transaction(async (db) => {
    return assignTask(db, v, actor);
  });
  await detail(req, res.status(201));
});
export async function assignTask(db, v, actor, runId = 0) {
  const code = v.complaintId ? "C" + v.complaintId : "B" + v.binId;
  requireState(
    !(
      await query(
        "SELECT 1 FROM route_claims WHERE resource_key=? AND run_id<>? FOR SHARE",
        [code, runId],
        db,
      )
    ).length,
    "Stop reserved for a route.",
  );
  const target = v.complaintId
    ? await one(
        "SELECT ward_id,status,priority_level,duplicate_of_id FROM complaints WHERE id=? FOR UPDATE",
        [v.complaintId],
        db,
      )
    : await one(
        "SELECT ward_id,status FROM waste_bins WHERE id=? FOR UPDATE",
        [v.binId],
        db,
      );
  requireState(
    !target.duplicate_of_id,
    "Assign collection to the primary complaint only.",
  );
  requireState(
    target.status === (v.complaintId ? "VERIFIED" : "ACTIVE"),
    "Select a verified complaint or active bin.",
  );
  const person = await one(
    `SELECT p.ward_id,p.availability_status,u.is_active FROM worker_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=? AND u.role='WORKER' FOR SHARE`,
    [v.workerId],
    db,
  );
  requireState(
    person.is_active &&
      person.availability_status === "AVAILABLE" &&
      person.ward_id === target.ward_id,
    "Choose an available worker in the same ward.",
  );
  const level = target.priority_level ?? v.priority ?? "MEDIUM";
  const { insertId } = await query(
    `INSERT INTO collection_tasks(task_number,complaint_id,bin_id,worker_id,assigned_by,priority_level,status,scheduled_at) VALUES(?,?,?,?,?,?,'ASSIGNED',?)`,
    [
      "T-" + randomUUID(),
      v.complaintId ?? null,
      v.binId ?? null,
      v.workerId,
      actor,
      level,
      new Date(v.scheduledAt),
    ],
    db,
  );
  if (v.complaintId) {
    if (!target.priority_level)
      await query(
        "UPDATE complaints SET priority_level=?,priority_explanation=? WHERE id=?",
        [
          level,
          v.priority
            ? "Manually assigned by administrator"
            : "Default assignment priority",
          v.complaintId,
        ],
        db,
      );
    await transition(db, v.complaintId, "VERIFIED", "ASSIGNED", actor);
  }
  await history(db, "task", insertId, null, "ASSIGNED", actor);
  await audit(db, actor, "ASSIGN_TASK", "collection_tasks", insertId);
  return insertId;
}
async function lock(req, db, status) {
  const row = await one(
    "SELECT t.id,t.status,t.complaint_id,t.bin_id FROM collection_tasks t JOIN worker_profiles p ON p.id=t.worker_id WHERE t.id=? AND p.user_id=? FOR UPDATE",
    [id.parse(req.params.id), req.user.id],
    db,
  );
  requireState(row.status === status);
  return row;
}
tasks.post(
  "/worker/tasks/:id/evidence",
  worker,
  upload("image", 1),
  async (req, res) => {
    const { evidenceType } = z
      .strictObject({ evidenceType: z.enum(["BEFORE", "AFTER"]) })
      .parse(req.body);
    await withPhotos(req.files, "task-evidence", async (db, [file]) => {
      const row = await lock(req, db, "IN_PROGRESS");
      const existing = await query(
        "SELECT evidence_type FROM task_evidence WHERE task_id=?",
        [row.id],
        db,
      );
      requireState(
        existing.length === (evidenceType === "BEFORE" ? 0 : 1) &&
          !existing.some((r) => r.evidence_type === evidenceType),
        "Upload one before photo followed by one after photo.",
      );
      await query(
        "INSERT INTO task_evidence(task_id,uploaded_by,evidence_type,storage_path,size_bytes,width,height) VALUES(?,?,?,?,?,?,?)",
        [row.id, req.user.id, evidenceType, ...file],
        db,
      );
    });
    await detail(req, res.status(201));
  },
);
for (const complete of [false, true]) {
  tasks.patch(
    "/worker/tasks/:id/" + (complete ? "complete" : "start"),
    worker,
    async (req, res) => {
      const actor = req.user.id;
      await transaction(async (db) => {
        const row = await lock(req, db, complete ? "IN_PROGRESS" : "ASSIGNED");
        const next = complete ? "COMPLETED" : "IN_PROGRESS";
        if (complete) {
          const v = completion.parse(req.body);
          const evidence = await query(
            "SELECT evidence_type FROM task_evidence WHERE task_id=? AND uploaded_by=?",
            [row.id, actor],
            db,
          );
          requireState(
            evidence.length === 2,
            "Before and after photos are required.",
          );
          await query(
            "UPDATE collection_tasks SET status=?,completed_at=UTC_TIMESTAMP(),collected_waste_kg=?,notes=? WHERE id=?",
            [next, v.collectedWasteKg, v.notes ?? null, row.id],
            db,
          );
          if (row.bin_id) {
            await query(
              "UPDATE waste_bins SET last_collected_at=UTC_TIMESTAMP(),current_fill_level=0,fill_source='COLLECTION' WHERE id=?",
              [row.bin_id],
              db,
            );
            await snapshot(db, row.bin_id, actor, true);
          }
        } else
          await query(
            "UPDATE collection_tasks SET status=?,started_at=UTC_TIMESTAMP() WHERE id=?",
            [next, row.id],
            db,
          );
        if (row.complaint_id)
          await transition(
            db,
            row.complaint_id,
            row.status,
            complete ? "RESOLVED" : next,
            actor,
          );
        await history(db, "task", row.id, row.status, next, actor);
        await routeProgress(db, row.id, next, actor);
        await audit(db, actor, next, "collection_tasks", row.id);
      });
      await detail(req, res);
    },
  );
}

async function routeProgress(db, task, next, actor) {
  const [r] = await query(
    `SELECT r.id,r.run_id run FROM collection_routes r JOIN route_stops s ON s.route_id=r.id
 WHERE s.task_id=? AND r.run_id IS NOT NULL AND r.status IN ('ASSIGNED','IN_PROGRESS') FOR UPDATE`,
    [task],
    db,
  );
  if (!r) return;
  await query("SELECT id FROM route_runs WHERE id=? FOR UPDATE", [r.run], db);
  await query(
    "UPDATE route_stops SET status=? WHERE task_id=? AND route_id=?",
    [next, task, r.id],
    db,
  );
  const pending = await query(
    "SELECT id FROM route_stops WHERE route_id=? AND status<>'COMPLETED' FOR UPDATE",
    [r.id],
    db,
  );
  await query(
    "UPDATE collection_routes SET status=? WHERE id=?",
    [pending.length ? "IN_PROGRESS" : "COMPLETED", r.id],
    db,
  );
  const active = await query(
    "SELECT id FROM collection_routes WHERE run_id=? AND status<>'COMPLETED' FOR UPDATE",
    [r.run],
    db,
  );
  await query(
    "UPDATE route_runs SET status=? WHERE id=?",
    [active.length ? "IN_PROGRESS" : "COMPLETED", r.run],
    db,
  );
  if (!active.length)
    await query("DELETE FROM route_claims WHERE run_id=?", [r.run], db);
  await audit(db, actor, "ROUTE_PROGRESS", "collection_routes", r.id);
}
