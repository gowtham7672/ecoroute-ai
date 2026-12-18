import { duplicates } from "./duplicates.js";
import { checkDuplicates } from "../services/duplicates.js";
import { vision, processImage } from "./vision.js";
import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { authorize, fail } from "../middleware/auth.js";
import { upload, withPhotos, photo } from "../middleware/photos.js";
import { query, transaction } from "../repositories/database.js";
import {
  one,
  records,
  history,
  timeline,
  transition,
  audit,
  requireState,
} from "../repositories/collections.js";
import { id } from "../validators/auth.js";
import { report, priority, text } from "../validators/collections.js";

export const complaints = Router();
complaints.use("/admin/duplicates", duplicates);
complaints.use(vision);
const citizen = authorize("CITIZEN"),
  admin = authorize("ADMIN");
const send = (res, data) => res.json({ success: true, data });
async function details(req, res) {
  const row = await records(req, false, true);
  const summary = await one(
    `SELECT c.duplicate_check duplicateCheck,
  (SELECT verification_status FROM duplicate_matches WHERE complaint_id=c.id OR matched_complaint_id=c.id
  ORDER BY FIELD(verification_status,'CONFIRMED','PENDING','DISMISSED'),id DESC LIMIT 1) duplicateStatus
  FROM complaints c WHERE c.id=?`,
    [row.id],
  );
  Object.assign(row, summary);
  row.images = await query(
    "SELECT id,ai_status aiStatus,width,height,size_bytes sizeBytes FROM complaint_images WHERE complaint_id=? ORDER BY id",
    [row.id],
  );
  row.history = await timeline("complaint", row.id);
  if (row.taskId)
    row.collection = await one(
      `SELECT scheduled_at scheduledAt,completed_at completedAt,collected_waste_kg collectedWasteKg,
 (SELECT id FROM task_evidence WHERE task_id=t.id AND evidence_type='BEFORE' AND t.status='COMPLETED') beforeId,
 (SELECT id FROM task_evidence WHERE task_id=t.id AND evidence_type='AFTER' AND t.status='COMPLETED') afterId FROM collection_tasks t WHERE id=?`,
      [row.taskId],
    );
  send(res, row);
}
complaints.post(
  "/complaints",
  citizen,
  upload("images", 3),
  async (req, res) => {
    const v = report.parse(req.body);
    const number = "C-" + randomUUID();
    const key = await withPhotos(req.files, "complaints", async (db, files) => {
      if (
        !(
          await query(
            "SELECT id FROM wards WHERE id=? FOR SHARE",
            [v.wardId],
            db,
          )
        ).length
      )
        fail(400, "Unknown ward");
      const { insertId } = await query(
        `INSERT INTO complaints(complaint_number,citizen_id,ward_id,title,description,latitude,longitude,address,location_type,status) VALUES(?,?,?,?,?,?,?,?,?,'OPEN')`,
        [
          number,
          req.user.id,
          v.wardId,
          v.title,
          v.description,
          v.latitude,
          v.longitude,
          v.address,
          v.locationType,
        ],
        db,
      );
      for (const file of files)
        await query(
          "INSERT INTO complaint_images(complaint_id,storage_path,size_bytes,width,height,ai_status) VALUES(?,?,?,?,?,'PENDING')",
          [insertId, ...file],
          db,
        );
      await history(db, "complaint", insertId, null, "OPEN", req.user.id);
      return insertId;
    });
    req.params.id = key;
    await checkDuplicates(key, req.user.id).catch(() =>
      console.warn("Duplicate check incomplete"),
    );
    for (const image of await query(
      "SELECT id FROM complaint_images WHERE complaint_id=?",
      [key],
    ))
      await processImage(image.id).catch(() =>
        console.warn("Analysis scheduling failed"),
      );
    await details(req, res.status(201));
  },
);
complaints.get("/complaints/my", citizen, async (req, res) =>
  send(res, await records(req)),
);
complaints.get("/admin/complaints", admin, async (req, res) =>
  send(res, await records(req)),
);
complaints.get("/admin/complaints/:id", admin, details);
complaints.get("/complaints/:id", details);
complaints.get("/complaints/:id/history", async (req, res) =>
  send(res, await timeline("complaint", (await records(req, false, true)).id)),
);
complaints.get("/complaints/:id/images/:imageId", async (req, res) => {
  const row = await records(req, false, true);
  await photo(
    res,
    await one(
      "SELECT storage_path FROM complaint_images WHERE complaint_id=? AND id=?",
      [row.id, id.parse(req.params.imageId)],
    ),
  );
});
for (const action of ["verify", "reject", "priority"]) {
  complaints.patch(
    "/admin/complaints/:id/" + action,
    admin,
    async (req, res) => {
      const key = id.parse(req.params.id),
        actor = req.user.id;
      await transaction(async (db) => {
        const { status, duplicate_of_id } = await one(
          "SELECT status,duplicate_of_id FROM complaints WHERE id=? FOR UPDATE",
          [key],
          db,
        );
        requireState(
          status === "OPEN" || (action === "priority" && status === "VERIFIED"),
        );
        requireState(
          !duplicate_of_id,
          "This report is linked to another collection.",
        );
        if (action === "reject")
          requireState(
            !(
              await query(
                "SELECT id FROM complaints WHERE duplicate_of_id=? LIMIT 1",
                [key],
                db,
              )
            ).length,
            "This complaint is the primary report for a confirmed match.",
          );
        if (action === "priority") {
          const v = z.strictObject({ priority }).parse(req.body);
          await query(
            "UPDATE complaints SET priority_level=?,priority_explanation='Manually assigned by administrator' WHERE id=?",
            [v.priority, key],
            db,
          );
        } else {
          const verified = action === "verify";
          if (verified)
            await query(
              "UPDATE complaints SET verified_by=?,verified_at=UTC_TIMESTAMP() WHERE id=?",
              [actor, key],
              db,
            );
          else
            await query(
              "UPDATE complaints SET rejection_reason=? WHERE id=?",
              [
                z.strictObject({ reason: text(500) }).parse(req.body).reason,
                key,
              ],
              db,
            );
          await transition(
            db,
            key,
            status,
            verified ? "VERIFIED" : "REJECTED",
            actor,
          );
        }
        await audit(
          db,
          actor,
          action.toUpperCase() + "_COMPLAINT",
          "complaints",
          key,
        );
      });
      await details(req, res);
    },
  );
}
