import { Router } from "express";
import { z } from "zod";
import { authorize, fail } from "../middleware/auth.js";
import { query, transaction } from "../repositories/database.js";
import {
  audit,
  one,
  requireState,
  syncLinked,
} from "../repositories/collections.js";
import { id, pagination } from "../validators/auth.js";
import { active, checkDuplicates } from "../services/duplicates.js";

export const duplicates = Router();
duplicates.use(authorize("ADMIN"));
const send = (res, data) => res.json({ success: true, data });
const filters = pagination.extend({
  status: z.enum(["PENDING", "CONFIRMED", "DISMISSED"]).default("PENDING"),
});
const fields = `SELECT d.id,d.verification_status status,d.image_hash_distance hashDistance,
 d.geographical_distance_m+0 metres,d.time_difference_seconds seconds,d.reviewed_at reviewedAt,
 d.complaint_id firstId,d.matched_complaint_id secondId,
 d.image_id firstImage,d.matched_image_id secondImage,
 a.complaint_number firstNumber,b.complaint_number secondNumber,
 a.title firstTitle,b.title secondTitle,a.address firstAddress,b.address secondAddress,
 a.status firstStatus,b.status secondStatus,a.created_at firstTime,b.created_at secondTime,
 a.latitude firstLat,a.longitude firstLng,b.latitude secondLat,b.longitude secondLng
 FROM duplicate_matches d JOIN complaints a ON a.id=d.complaint_id JOIN complaints b ON b.id=d.matched_complaint_id`;

duplicates.get("/", async (req, res) => {
  const { status, page, limit } = filters.parse(req.query);
  const rows = await query(
    fields +
      " WHERE d.verification_status=? ORDER BY d.id DESC LIMIT " +
      (limit + 1) +
      " OFFSET " +
      (page - 1) * limit,
    [status],
  );
  send(res, { items: rows.slice(0, limit), more: rows.length > limit });
});
duplicates.get("/unchecked", async (req, res) => {
  const { page, limit } = pagination.parse(req.query);
  const rows = await query(
    `SELECT id,complaint_number number,title,duplicate_check state FROM complaints
 WHERE duplicate_check IN ('NOT_RUN','FAILED') AND status IN (?,?,?,?) AND duplicate_of_id IS NULL
 ORDER BY id LIMIT ${limit + 1} OFFSET ${(page - 1) * limit}`,
    active,
  );
  send(res, { items: rows.slice(0, limit), more: rows.length > limit });
});
duplicates.post("/retry/:id", async (req, res) => {
  const key = id.parse(req.params.id);
  await one("SELECT id FROM complaints WHERE id=?", [key]);
  await audit(undefined, req.user.id, "DUPLICATE_RETRY", "complaints", key);
  const status = await checkDuplicates(key, req.user.id);
  if (status === "FAILED")
    fail(
      424,
      "Some photos could not be hashed. Retry when the service is available.",
    );
  send(res, { status });
});
duplicates.get("/:id", async (req, res) =>
  send(res, await one(fields + " WHERE d.id=?", [id.parse(req.params.id)])),
);

async function link(db, rows, actor) {
  // Lock targets in the same order as the matcher and task assignment.
  requireState(
    rows.every((r) => active.includes(r.status)),
    "Only active complaints can be linked.",
  );
  const roots = rows.map((r) => r.duplicate_of_id ?? r.id);
  if (roots[0] === roots[1]) return;
  requireState(
    rows.every((r) => !r.duplicate_of_id),
    "A report already belongs to another collection. Review its primary report.",
  );
  const assigned = (r) => ["ASSIGNED", "IN_PROGRESS"].includes(r.status);
  requireState(
    !rows.every(assigned),
    "Both complaints already have tasks. No tasks were cancelled.",
  );
  const [primary, secondary] = assigned(rows[1]) ? [rows[1], rows[0]] : rows;
  await query(
    "UPDATE complaints SET duplicate_of_id=? WHERE id=? OR duplicate_of_id=?",
    [primary.id, secondary.id, secondary.id],
    db,
  );
  await syncLinked(db, primary.id, primary.status, actor);
}

for (const [action, status] of [
  ["confirm", "CONFIRMED"],
  ["dismiss", "DISMISSED"],
]) {
  duplicates.patch("/:id/" + action, async (req, res) => {
    const key = id.parse(req.params.id);
    z.strictObject({}).parse(req.body ?? {});
    const pair = await one(
      "SELECT complaint_id,matched_complaint_id FROM duplicate_matches WHERE id=?",
      [key],
    );
    await transaction(async (db) => {
      const rows = await query(
        "SELECT id,status,duplicate_of_id FROM complaints WHERE id IN (?,?) ORDER BY id FOR UPDATE",
        [pair.complaint_id, pair.matched_complaint_id],
        db,
      );
      const result = await query(
        "UPDATE duplicate_matches SET verification_status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP() WHERE id=? AND verification_status='PENDING'",
        [status, req.user.id, key],
        db,
      );
      requireState(
        result.affectedRows === 1,
        "This match was already reviewed.",
      );
      if (action === "confirm") await link(db, rows, req.user.id);
      await audit(
        db,
        req.user.id,
        "DUPLICATE_" + status,
        "duplicate_matches",
        key,
      );
    });
    send(res, { id: key, status });
  });
}
