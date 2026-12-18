import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { authorize, fail } from "../middleware/auth.js";
import { transaction, query } from "../repositories/database.js";
import { audit, one, requireState } from "../repositories/collections.js";
import { calculate } from "../services/priority.js";
import { id } from "../validators/auth.js";
import { priority, text } from "../validators/collections.js";

export const priorities = Router();
priorities.use(authorize("ADMIN"));
const importance = Object.fromEntries(
  Object.entries(env)
    .filter(([key]) => key.startsWith("IMPORTANCE_"))
    .map(([key, v]) => [key.slice(11), v]),
);
const editable = z.strictObject({
  kg: z
    .number()
    .positive()
    .max(999999999.999)
    .multipleOf(0.001)
    .nullable()
    .optional(),
  note: text(500).nullable().optional(),
  category: z.enum(Object.keys(importance)).nullable().optional(),
});
const eligible =
  "c.duplicate_of_id IS NULL AND c.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS')";
const select = `SELECT c.id,c.complaint_number number,c.title,c.status,c.ward_id wardId,c.latitude,c.longitude,
 c.created_at createdAt,c.location_type locationType,c.priority_level priority,c.priority_score+0 score,
 s.breakdown,s.calculated_at calculatedAt,o.level overrideLevel,o.reason overrideReason,
 c.priority_explanation priorExplanation,c.estimated_waste_kg kg FROM complaints c
 LEFT JOIN priority_scores s ON s.id=(SELECT MAX(id) FROM priority_scores WHERE complaint_id=c.id)
 LEFT JOIN priority_overrides o ON o.id=(SELECT MAX(id) FROM priority_overrides WHERE complaint_id=c.id)
 WHERE ${eligible}`;
const send = (res, data) => res.json({ success: true, data });
priorities.get("/", async (req, res) => {
  const { high } = z
    .strictObject({ high: z.literal("true").optional() })
    .parse(req.query);
  const rows = await query(
    select +
      (high ? " AND c.priority_level IN ('HIGH','CRITICAL','URGENT')" : "") +
      ` ORDER BY CASE c.priority_level WHEN 'CRITICAL' THEN 4 WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 1 ELSE 0 END DESC,c.priority_score DESC,c.created_at,c.id`,
  );
  send(res, { rows, importance });
});

async function persistLevel(db, key, value, explanation) {
  await query(
    "UPDATE complaints SET priority_level=?,priority_explanation=? WHERE id=?",
    [value, explanation, key],
    db,
  );
  await query(
    "UPDATE collection_tasks SET priority_level=? WHERE complaint_id=? AND status IN ('ASSIGNED','IN_PROGRESS')",
    [value, key],
    db,
  );
}
export async function override(db, key, actor, value, reason) {
  const row = await one(
    "SELECT priority_level,priority_score FROM complaints c WHERE c.id=? AND " +
      eligible +
      " FOR UPDATE",
    [key],
    db,
  );
  let effective = value;
  if (value === null) {
    requireState(
      row.priority_score != null,
      "Calculate the priority before reverting.",
    );
    effective = (
      await one(
        "SELECT level FROM priority_scores WHERE complaint_id=? ORDER BY id DESC LIMIT 1",
        [key],
        db,
      )
    ).level;
  }
  await query(
    "INSERT INTO priority_overrides(complaint_id,actor_id,level,reason) VALUES(?,?,?,?)",
    [key, actor, value, reason],
    db,
  );
  await persistLevel(
    db,
    key,
    effective,
    value ? "Administrator override" : "Calculated priority",
  );
  await audit(
    db,
    actor,
    value ? "OVERRIDE_PRIORITY" : "RESTORE_PRIORITY",
    "complaints",
    key,
  );
}
priorities.patch("/:id/override", async (req, res) => {
  const key = id.parse(req.params.id);
  const v = z
    .strictObject({ level: priority.nullable(), reason: text(500) })
    .parse(req.body);
  await transaction((db) => override(db, key, req.user.id, v.level, v.reason));
  send(res, { id: key });
});

async function recalculate(req, res) {
  const key = req.params.id ? id.parse(req.params.id) : null;
  const changes = (key ? editable : z.strictObject({})).parse(req.body ?? {});
  const actor = req.user.id;
  const count = await transaction(async (db) => {
    const targets = await query(
      "SELECT c.id FROM complaints c WHERE " +
        eligible +
        (key ? " AND c.id=?" : "") +
        " ORDER BY c.id FOR UPDATE",
      key ? [key] : [],
      db,
    );
    if (key && !targets.length)
      fail(404, "Active primary complaint unavailable");
    const rows = await query(
      select + (key ? " AND c.id=?" : ""),
      key ? [key] : [],
      db,
    );
    const now = new Date();
    const nearby = await query(
      `SELECT id,latitude,longitude FROM complaints WHERE duplicate_of_id IS NULL AND status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS','RESOLVED')
   AND created_at BETWEEN ? AND ? AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180`,
      [new Date(+now - 30 * 86400000), now],
      db,
    );
    const bins = await query(
      `SELECT b.id,b.ward_id wardId,b.latitude,b.longitude,MAX(p.predicted_fill_level)+0 peak FROM waste_bins b
  JOIN bin_readings r ON r.id=(SELECT i.id FROM bin_readings i WHERE i.bin_id=b.id AND i.data_source='MANUAL' ORDER BY i.recorded_at DESC,i.id DESC LIMIT 1)
  JOIN bin_predictions p ON p.reading_id=r.id AND p.bin_id=b.id AND p.data_source='MANUAL'
   AND p.id=(SELECT MAX(m.id) FROM bin_predictions m WHERE m.reading_id=r.id AND m.horizon_hours=p.horizon_hours AND m.data_source='MANUAL')
  WHERE b.status='ACTIVE' AND b.is_demo=0 AND b.fill_source='MANUAL' AND (b.last_collected_at IS NULL OR b.last_collected_at<r.recorded_at) AND b.capacity_kg=r.capacity_kg AND b.area_type=r.area_type AND b.current_fill_level=r.fill_level
   AND p.prediction_target_at>? AND p.horizon_hours IN (24,48) GROUP BY b.id`,
      [now],
      db,
    );
    for (const row of rows) {
      const inputs = {
        kg: null,
        note: null,
        category: null,
        ...row.breakdown?.inputs,
        ...changes,
      };
      if (inputs.kg == null) inputs.note = null;
      if (
        inputs.kg != null &&
        (!inputs.note ||
          (changes.kg != null &&
            changes.kg !== row.breakdown?.inputs.kg &&
            !changes.note))
      )
        fail(400, "Document the weight estimate.");
      const result = calculate(row, nearby, bins, inputs, importance, now);
      result.dataSource = env.NODE_ENV === "test" ? "SIMULATED" : "OBSERVED";
      await query(
        "INSERT INTO priority_scores(complaint_id,actor_id,score,level,breakdown) VALUES(?,?,?,?,?)",
        [row.id, actor, result.score, result.level, JSON.stringify(result)],
        db,
      );
      await query(
        "UPDATE complaints SET priority_score=? WHERE id=?",
        [result.score, row.id],
        db,
      );
      if ("kg" in changes)
        await query(
          "UPDATE complaints SET estimated_waste_kg=? WHERE id=?",
          [inputs.kg, row.id],
          db,
        );
      // Preserve pre-migration manual choices as well as explicitly logged overrides.
      if (
        !row.breakdown &&
        row.priority &&
        row.priorExplanation !== "Default assignment priority" &&
        !row.overrideLevel
      ) {
        await query(
          "INSERT INTO priority_overrides(complaint_id,actor_id,level,reason) VALUES(?,?,?,?)",
          [
            row.id,
            actor,
            row.priority,
            "Preserved pre-scoring priority at first calculation",
          ],
        );
      } else if (!row.overrideLevel)
        await persistLevel(db, row.id, result.level, result.explanation);
      await audit(db, actor, "CALCULATE_PRIORITY", "complaints", row.id);
    }
    return rows.length;
  });
  send(res, { count });
}
priorities.post("/recalculate", recalculate);
priorities.post("/:id/calculate", recalculate);
