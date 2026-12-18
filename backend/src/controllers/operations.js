import { snapshot } from "../repositories/readings.js";
import { Router } from "express";
import { authorize, fail } from "../middleware/auth.js";
import { query, transaction } from "../repositories/database.js";
import { one, audit, requireState } from "../repositories/collections.js";
import { bin } from "../validators/collections.js";
import { id } from "../validators/auth.js";
export const operations = Router();
const admin = authorize("ADMIN");
const fields = {
  code: "bin_code",
  name: "name",
  wardId: "ward_id",
  latitude: "latitude",
  longitude: "longitude",
  capacity: "capacity_kg",
  type: "waste_type",
  fill: "current_fill_level",
  status: "status",
};
async function save(req, res) {
  const key = req.params.id ? id.parse(req.params.id) : null;
  const schema = !key
    ? bin
    : req.path.endsWith("/status")
      ? bin.pick({ status: true })
      : bin.partial();
  const data = schema.parse(req.body);
  if (!Object.keys(data).length) fail(400, "Provide bin details");
  const changes = Object.entries(data).map(([k, v]) => [fields[k], v]);
  if ("fill" in data)
    changes.push(["fill_source", data.fill == null ? null : "MANUAL"]);
  const result = await transaction(async (db) => {
    if (key) {
      await one("SELECT id FROM waste_bins WHERE id=? FOR UPDATE", [key], db);
      const active = await query(
        "SELECT id FROM collection_tasks WHERE active_target=?",
        ["B" + key],
        db,
      );
      requireState(
        !active.length,
        "Finish the active collection before editing this bin.",
      );
    }
    if (
      data.wardId &&
      !(
        await query(
          "SELECT id FROM wards WHERE id=? FOR SHARE",
          [data.wardId],
          db,
        )
      ).length
    )
      fail(400, "Unknown ward");
    const update = changes.map(([column]) => column + "=?").join(",");
    const args = changes.map(([, value]) => value);
    const result = await query(
      key
        ? "UPDATE waste_bins SET " + update + " WHERE id=?"
        : "INSERT INTO waste_bins SET " + update,
      key ? [...args, key] : args,
      db,
    );
    const binId = key ?? result.insertId;
    if (data.fill != null) await snapshot(db, binId, req.user.id);
    await audit(
      db,
      req.user.id,
      key ? "UPDATE_BIN" : "CREATE_BIN",
      "waste_bins",
      binId,
    );
    return binId;
  });
  res.status(key ? 200 : 201).json({ success: true, data: { id: result } });
}
operations.post("/admin/bins", admin, save);
operations.patch(["/admin/bins/:id", "/admin/bins/:id/status"], admin, save);
operations.get("/operations/summary", async (req, res) => {
  const { role, id } = req.user;
  let data;
  if (role === "WORKER") {
    data = await one(
      `SELECT COUNT(*) total,COUNT(IF(t.status='ASSIGNED',1,NULL)) pending,COUNT(IF(t.status='IN_PROGRESS',1,NULL)) inProgress,COUNT(IF(t.status='COMPLETED',1,NULL)) completed,COUNT(IF(b.is_demo,1,NULL)) demoTasks,
      COALESCE(SUM(IF(b.is_demo,0,t.collected_waste_kg)),0) kilograms
      FROM collection_tasks t LEFT JOIN waste_bins b ON b.id=t.bin_id JOIN worker_profiles p ON t.worker_id=p.id WHERE p.user_id=?`,
      [id],
    );
    const today = new Date().toISOString().slice(0, 10);
    data.activity = await query(
      `SELECT t.id,t.task_number number,t.scheduled_at atTime,t.status,b.is_demo isDemo FROM collection_tasks t LEFT JOIN waste_bins b ON b.id=t.bin_id JOIN worker_profiles p ON p.id=t.worker_id WHERE p.user_id=? AND t.scheduled_at>=? AND t.scheduled_at<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY t.scheduled_at`,
      [id, today, today],
    );
  } else {
    const all = role === "ADMIN";
    const scope = all ? "" : " WHERE citizen_id=?";
    const args = all ? [] : [id];
    data = await one(
      `SELECT COUNT(*) total,COUNT(IF(status='OPEN',1,NULL)) pending,COUNT(IF(status='VERIFIED',1,NULL)) verified,COUNT(IF(status='IN_PROGRESS',1,NULL)) inProgress,COUNT(IF(status='RESOLVED',1,NULL)) resolved FROM complaints` +
        scope,
      args,
    );
    if (all)
      Object.assign(
        data,
        await one(
          "SELECT COUNT(*) activeTasks,COUNT(IF(b.is_demo,1,NULL)) demoTasks FROM collection_tasks t LEFT JOIN waste_bins b ON b.id=t.bin_id WHERE t.active_target IS NOT NULL",
          [],
        ),
      );
    data.activity = await query(
      all
        ? `SELECT id,complaint_number number,updated_at atTime,status,'complaints' kind,0 isDemo FROM complaints
        UNION ALL SELECT t.id,t.task_number,t.updated_at,t.status,'tasks',b.is_demo FROM collection_tasks t LEFT JOIN waste_bins b ON b.id=t.bin_id ORDER BY atTime DESC LIMIT 5`
        : "SELECT id,complaint_number number,updated_at atTime,status FROM complaints" +
            scope +
            " ORDER BY updated_at DESC LIMIT 5",
      args,
    );
  }
  res.json({ success: true, data });
});
