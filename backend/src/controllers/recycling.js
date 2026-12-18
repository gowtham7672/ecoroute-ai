import { Router } from "express";
import { z } from "zod";
import { authorize } from "../middleware/auth.js";
import { upload, withPhotos, photo } from "../middleware/photos.js";
import { query, transaction } from "../repositories/database.js";
import {
  one,
  pickupWorker,
  requireState,
} from "../repositories/collections.js";
import { record, list, stats, log, store } from "../repositories/recycling.js";
import { listing, actions } from "../validators/recycling.js";
import { id } from "../validators/auth.js";
export const recycling = Router();
recycling.use(authorize("ADMIN", "CITIZEN", "WORKER"));
const send = (res, data) => res.json({ success: true, data });
const fields =
  "ward_id=?,title=?,description=?,material_type=?,quantity_kg=?,address=?,latitude=?,longitude=?,preferred_date=?";
const values = (v) => [
  v.wardId,
  v.title,
  v.description,
  v.material,
  v.estimatedKg,
  v.address,
  v.latitude,
  v.longitude,
  v.preferredDate,
];
const ward = (db, v) =>
  one("SELECT id FROM wards WHERE id=? FOR SHARE", [v.wardId], db);
recycling.post(
  "/",
  authorize("CITIZEN"),
  upload("images", 3),
  async (req, res) => {
    const v = listing.parse(req.body),
      actor = req.user.id;
    const key = await withPhotos(req.files, "recycling", async (db, files) => {
      await ward(db, v);
      const { insertId: key } = await query(
        "INSERT INTO recycling_listings SET citizen_id=?,status='PENDING'," +
          fields,
        [actor, ...values(v)],
        db,
      );
      await query(
        "INSERT INTO recycling_requests(listing_id,requested_by,requested_quantity_kg,status,municipal) VALUES(?,?,?,'PENDING',1)",
        [key, actor, v.estimatedKg],
        db,
      );
      await store(db, key, actor, "LISTING", files);
      await log(db, key, actor, "CREATE", "PENDING");
      return key;
    });
    send(res.status(201), { id: key });
  },
);
recycling.get("/", async (req, res) => send(res, await list(req)));
recycling.get("/stats", authorize("ADMIN", "CITIZEN"), async (req, res) =>
  send(res, await transaction((db) => stats(req.user, db))),
);
recycling.get("/:id", async (req, res) => {
  const row = await record(req);
  const citizen = req.user.role === "CITIZEN";
  row.photos = await query(
    "SELECT id,kind FROM recycling_photos WHERE listing_id=?" +
      (citizen ? " AND kind='LISTING'" : "") +
      " ORDER BY id",
    [row.id],
  );
  row.history = await query(
    "SELECT event,status,notes,created_at createdAt FROM recycling_history WHERE listing_id=?" +
      (citizen ? " AND event NOT IN ('PROBLEM','RESOLVE','EVIDENCE')" : "") +
      " ORDER BY id",
    [row.id],
  );
  send(res, row);
});
recycling.get("/:id/photos/:photoId", async (req, res) => {
  const row = await record(req);
  await photo(
    res,
    await one(
      "SELECT storage_path FROM recycling_photos WHERE listing_id=? AND id=?" +
        (req.user.role === "CITIZEN" ? " AND kind='LISTING'" : ""),
      [row.id, id.parse(req.params.photoId)],
    ),
  );
});
recycling.post(
  "/:id/evidence",
  authorize("WORKER"),
  upload("images", 3),
  async (req, res) => {
    z.strictObject({}).parse(req.body);
    await withPhotos(req.files, "recycling", async (db, files) => {
      const row = await record(req, db);
      requireState(row.status === "IN_PROGRESS" && !row.problem);
      const existing = await query(
        "SELECT id FROM recycling_photos WHERE listing_id=? AND kind='EVIDENCE' FOR UPDATE",
        [row.id],
        db,
      );
      requireState(
        existing.length + files.length <= 3,
        "Maximum three evidence photos.",
      );
      await store(db, row.id, req.user.id, "EVIDENCE", files);
      await log(db, row.id, req.user.id, "EVIDENCE", row.status);
    });
    send(res.status(201), { id: +req.params.id });
  },
);
for (const [event, [role, states, next, schema]] of Object.entries(actions)) {
  recycling.patch("/:id/" + event, authorize(role), async (req, res) => {
    const v = schema.parse(req.body ?? {}),
      actor = req.user.id;
    const result = await transaction(async (db) => {
      const row = await record(req, db);
      const key = row.id,
        status = next ?? row.status;
      requireState(states.includes(row.status));
      if (row.problem)
        requireState(
          ["resolve", "cancel"].includes(event),
          "Resolve the reported problem before continuing.",
        );
      if (["approve", "assign"].includes(event) && row.material === "E_WASTE")
        requireState(
          v.specialistConfirmed,
          "Confirm specialist handling arrangements.",
        );
      const update = (set, ...args) =>
        query(
          "UPDATE recycling_requests SET " + set + " WHERE municipal_listing=?",
          [...args, key],
          db,
        );
      switch (event) {
        case "edit":
          await ward(db, v);
          await query(
            "UPDATE recycling_listings SET " + fields + " WHERE id=?",
            [...values(v), key],
            db,
          );
          await update("requested_quantity_kg=?", v.estimatedKg);
          break;
        case "approve":
          requireState(
            v.material === row.material,
            "Verify the current material category.",
          );
          await update("reviewed_by=?,reviewed_at=UTC_TIMESTAMP()", actor);
          break;
        case "reject":
          await update(
            "reviewed_by=?,reviewed_at=UTC_TIMESTAMP(),decision_reason=?",
            actor,
            v.reason,
          );
          break;
        case "cancel":
          await update("decision_reason=?", v.reason);
          break;
        case "assign": {
          const date = await pickupWorker(
            db,
            v.workerId,
            row.wardId,
            new Date(v.scheduledAt),
            true,
          );
          await update(
            "assigned_worker_id=?,assigned_by=?,scheduled_at=?",
            v.workerId,
            actor,
            date,
          );
          break;
        }
        case "start":
          await update("started_at=UTC_TIMESTAMP()");
          break;
        case "problem":
          await update("problem=?", v.reason);
          break;
        case "resolve":
          requireState(row.problem);
          await update("problem=NULL");
          break;
        case "collect":
          requireState(
            (
              await query(
                "SELECT id FROM recycling_photos WHERE listing_id=? AND kind='EVIDENCE' AND uploaded_by=? FOR SHARE",
                [key, actor],
                db,
              )
            ).length,
            "Upload collection evidence first.",
          );
          await update(
            "actual_kg=?,material_condition=?,collected_at=UTC_TIMESTAMP()",
            v.actualKg,
            v.condition,
          );
          break;
        case "complete":
          requireState(
            +row.actualKg === v.verifiedKg,
            "Confirm the recorded weight.",
          );
          await update("verified_by=?,completed_at=UTC_TIMESTAMP()", actor);
          break;
      }
      await update("status=?", status);
      await query(
        "UPDATE recycling_listings SET status=? WHERE id=?",
        [status, key],
        db,
      );
      await log(db, key, actor, event.toUpperCase(), status, v.reason ?? null);
      return { id: key, status };
    });
    send(res, result);
  });
}
