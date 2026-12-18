import { material } from "../validators/recycling.js";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query, transaction } from "../repositories/database.js";
import {
  one,
  records,
  audit,
  requireState,
} from "../repositories/collections.js";
import { authorize } from "../middleware/auth.js";
import { original, annotate, discard, photo } from "../middleware/photos.js";
import { analyze } from "../services/ai.js";
import { id } from "../validators/auth.js";

export const vision = Router();
const admin = authorize("ADMIN");
const send = (res, data) => res.json({ success: true, data });
const fields = `i.id,i.ai_attempt attempt,i.complaint_id complaintId,width,height,ai_status status,ai_error error,ai_model model,ai_ms processingTimeMs,ai_processed processedAt,assessment,dumping_confirmed dumpingConfirmed,verified_material verifiedMaterial,ai_review review,review_note reviewNote,annotated_path IS NOT NULL annotated`;
async function results(condition, args) {
  const images = await query(
    "SELECT " + fields + " FROM complaint_images i " + condition,
    args,
  );
  if (!images.length) return [];
  const objects = await query(
    `SELECT complaint_image_id imageId,class_id classId,detected_class label,waste_category category,confidence+0 confidence,bounding_box box,model_name modelName,model_version modelVersion FROM ai_detections WHERE complaint_image_id IN (${images.map(() => "?")}) ORDER BY id`,
    images.map((i) => i.id),
  );
  return images.map((i) => ({
    ...i,
    detections: objects.filter((d) => d.imageId === i.id),
  }));
}

export async function processImage(key) {
  const attempt = randomUUID();
  const row = await one(
    "SELECT i.*,c.location_type FROM complaint_images i JOIN complaints c ON c.id=i.complaint_id WHERE i.id=?",
    [key],
  );
  await query(
    "UPDATE complaint_images SET ai_attempt=?,ai_status='PENDING',ai_error=NULL WHERE id=?",
    [attempt, key],
  );
  let path;
  try {
    const bytes = await original(row.storage_path);
    const { model, assessment, detections, processing_time_ms } = await analyze(
      bytes,
      row,
    );
    path = await annotate(bytes, row, detections);
    const old = await transaction(async (db) => {
      const current = await one(
        "SELECT ai_attempt,annotated_path FROM complaint_images WHERE id=? FOR UPDATE",
        [key],
        db,
      );
      if (current.ai_attempt !== attempt) throw Error();
      await query(
        "DELETE FROM ai_detections WHERE complaint_image_id=?",
        [key],
        db,
      );
      for (const d of detections)
        await query(
          "INSERT INTO ai_detections(complaint_image_id,class_id,detected_class,waste_category,confidence,bounding_box,model_name,model_version) VALUES(?,?,?,?,?,?,?,?)",
          [
            key,
            d.class_id,
            d.class_name,
            d.waste_category,
            d.confidence,
            JSON.stringify(d.bounding_box),
            model.name,
            model.version,
          ],
          db,
        );
      await query(
        "UPDATE complaint_images SET ai_status='COMPLETED',ai_processed=UTC_TIMESTAMP(),ai_model=?,assessment=?,ai_ms=?,annotated_path=?,ai_review=NULL,review_note=NULL,dumping_confirmed=NULL,verified_material=NULL WHERE id=?",
        [
          JSON.stringify(model),
          JSON.stringify(assessment),
          processing_time_ms,
          path,
          key,
        ],
        db,
      );
      return current.annotated_path;
    });
    await discard(old);
  } catch {
    await discard(path);
    await query(
      "UPDATE complaint_images SET ai_status='FAILED',ai_error='Analysis unavailable' WHERE id=? AND ai_attempt=?",
      [key, attempt],
    );
  }
}
vision.get("/complaints/:id/ai-analysis", async (req, res) => {
  const row = await records(req, false, true);
  const images = await results("WHERE complaint_id=? ORDER BY id", [row.id]);
  if (req.user.role !== "ADMIN")
    for (const image of images) {
      delete image.reviewNote;
      delete image.verifiedMaterial;
      delete image.dumpingConfirmed;
    }
  send(res, images);
});
vision.get(
  "/complaints/:id/ai-analysis/images/:imageId/annotated",
  async (req, res) => {
    const row = await records(req, false, true);
    await photo(
      res,
      await one(
        "SELECT annotated_path storage_path FROM complaint_images WHERE complaint_id=? AND id=?",
        [row.id, id.parse(req.params.imageId)],
      ),
    );
  },
);
vision.post("/admin/ai/reprocess/:imageId", admin, async (req, res) => {
  const key = id.parse(req.params.imageId);
  await processImage(key);
  send(res, (await results("WHERE id=?", [key]))[0]);
});
vision.patch("/admin/ai/review/:imageId", admin, async (req, res) => {
  const key = id.parse(req.params.imageId);
  const { decision, note, attempt, dumpingConfirmed, verifiedMaterial } = z
    .object({
      decision: z.enum(["APPROVED", "REJECTED", "CORRECTED"]),
      note: z.string().trim().min(1).max(500),
      attempt: z.uuid(),
      dumpingConfirmed: z.boolean().nullable().optional(),
      verifiedMaterial: material.nullable().optional(),
    })
    .parse(req.body);
  await transaction(async (db) => {
    const updated = await query(
      "UPDATE complaint_images SET ai_review=?,review_note=?,dumping_confirmed=IF(?,?,dumping_confirmed),verified_material=IF(?,?,verified_material) WHERE id=? AND ai_status='COMPLETED' AND ai_attempt=?",
      [
        decision,
        note,
        dumpingConfirmed !== undefined,
        dumpingConfirmed ?? null,
        verifiedMaterial !== undefined,
        verifiedMaterial ?? null,
        key,
        attempt,
      ],
      db,
    );
    requireState(updated.affectedRows);
    await audit(db, req.user.id, "AI_" + decision, "complaint_images", key);
  });
  send(res, { decision });
});
vision.get("/admin/ai/detections", admin, async (req, res) => {
  const { page, limit } = z
    .object({
      page: id.default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .parse(req.query);
  const totals = await one(
    `SELECT COUNT(*) total,COUNT(IF(ai_status IN ('COMPLETED','FAILED'),1,NULL)) processed,COUNT(IF(ai_status='COMPLETED',1,NULL)) successful,COUNT(IF(ai_status='FAILED',1,NULL)) failed,COUNT(IF(ai_review IS NULL AND assessment->>'$.suspected_dumping'='true',1,NULL)) awaiting FROM complaint_images`,
    [],
  );
  const distribution = (column) =>
    query(
      `SELECT ${column} label,COUNT(*) count FROM ai_detections WHERE ${column} IS NOT NULL GROUP BY ${column} ORDER BY count DESC`,
    );
  send(res, {
    page,
    limit,
    totals,
    objects: await distribution("detected_class"),
    categories: await distribution("waste_category"),
    images: await results(
      `ORDER BY (ai_review IS NULL AND assessment->>'$.suspected_dumping'='true') DESC,id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      [],
    ),
  });
});
