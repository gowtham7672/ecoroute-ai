import { query } from "./database.js";
import { requireState } from "./collections.js";
export async function inventory(demo, db, own = 0) {
  const claims = new Set(
    (
      await query(
        "SELECT resource_key k FROM route_claims WHERE run_id<>?",
        [own],
        db,
      )
    ).map((r) => r.k),
  );
  const workers = await query(
    `SELECT w.id,w.ward_id wardId,u.full_name name FROM worker_profiles w JOIN users u ON w.user_id=u.id
 WHERE w.availability_status='AVAILABLE' AND u.is_active AND u.role='WORKER' ORDER BY w.id`,
    [],
    db,
  );
  const vehicles = await query(
    `SELECT id,registration_number registration,COALESCE(name,registration_number) name,vehicle_type type,capacity_kg capacity,assigned_worker_id workerId,status,is_active active FROM vehicles WHERE is_demo=? ORDER BY id`,
    [demo],
    db,
  );
  for (const v of vehicles) {
    const worker = workers.find((w) => w.id === v.workerId);
    v.capacity = +v.capacity;
    v.wardId = worker?.wardId ?? null;
    v.worker = worker?.name ?? null;
    v.available = !!(
      v.active &&
      v.status === "AVAILABLE" &&
      !claims.has("V" + v.id) &&
      (demo || (worker && !claims.has("W" + worker.id)))
    );
  }
  const depots = await query(
    "SELECT id,name,address,latitude,longitude,is_active active FROM depots WHERE is_demo=? ORDER BY id",
    [demo],
    db,
  );
  const reports = demo
    ? []
    : await query(
        `SELECT CONCAT('C',c.id) code,c.title name,c.ward_id wardId,c.latitude,c.longitude,c.estimated_waste_kg kg,c.priority_score score,
 COALESCE(c.priority_level,t.priority_level,'MEDIUM') priority,t.id taskId,t.worker_id workerId,t.status taskStatus
 FROM complaints c LEFT JOIN collection_tasks t ON t.active_target=CONCAT('C',c.id)
 WHERE c.duplicate_of_id IS NULL AND (c.status='VERIFIED' OR (c.status IN ('ASSIGNED','IN_PROGRESS') AND t.id IS NOT NULL)) ORDER BY c.id`,
        [],
        db,
      );
  const bins = await query(
    `SELECT CONCAT('B',b.id) code,b.name,b.ward_id wardId,b.latitude,b.longitude,b.capacity_kg capacity,
 b.current_fill_level fill,b.fill_source source,t.id taskId,t.worker_id workerId,t.status taskStatus,t.priority_level priority,
 (SELECT p.risk_level FROM bin_predictions p WHERE p.bin_id=b.id AND p.reading_id=r.id AND p.data_source=r.data_source
 AND (b.is_demo OR p.prediction_target_at>UTC_TIMESTAMP()) AND p.id=(SELECT MAX(q.id) FROM bin_predictions q WHERE q.reading_id=r.id AND q.horizon_hours=p.horizon_hours AND q.data_source=r.data_source)
 ORDER BY p.predicted_fill_level DESC LIMIT 1) risk
 FROM waste_bins b LEFT JOIN collection_tasks t ON t.active_target=CONCAT('B',b.id)
 LEFT JOIN bin_readings r ON r.id=(SELECT i.id FROM bin_readings i WHERE i.bin_id=b.id AND i.data_source=IF(b.is_demo,'SIMULATED','MANUAL') ORDER BY i.recorded_at DESC,i.id DESC LIMIT 1)
 AND (b.is_demo OR (b.fill_source='MANUAL' AND b.capacity_kg=r.capacity_kg AND b.area_type=r.area_type AND b.current_fill_level=r.fill_level AND (b.last_collected_at IS NULL OR r.recorded_at>b.last_collected_at)))
 WHERE b.status='ACTIVE' AND b.is_demo=? ORDER BY b.id`,
    [demo],
    db,
  );
  const candidates = [];
  for (const r of [...reports, ...bins]) {
    if (claims.has(r.code)) continue;
    if (r.capacity) {
      const high = ["HIGH", "CRITICAL"].includes(r.risk);
      if (
        !demo &&
        !r.taskId &&
        !high &&
        !(r.source === "MANUAL" && +r.fill >= 80)
      )
        continue;
      if (high && !["CRITICAL", "URGENT"].includes(r.priority))
        r.priority = r.risk;
      r.priority ??= +r.fill >= 80 ? "HIGH" : "MEDIUM";
      if (r.source === "MANUAL" && +r.fill > 0)
        r.kg = Math.round(r.capacity * r.fill * 10) / 1000 || null;
    }
    candidates.push({
      ...r,
      latitude: +r.latitude,
      longitude: +r.longitude,
      kg: r.kg ? +r.kg : null,
      score: r.score == null ? null : +r.score,
    });
  }
  return { vehicles, workers: demo ? [] : workers, depots, candidates };
}
export function prepare(data, v) {
  const depot = (id) => data.depots.find((d) => d.id === id && d.active);
  const vehicles = v.vehicles.map((id) =>
    data.vehicles.find((x) => x.id === id && x.available),
  );
  requireState(
    depot(v.startId) && depot(v.endId) && vehicles.every(Boolean),
    "Refresh unavailable depots or vehicles.",
  );
  requireState(
    v.demo || new Set(vehicles.map((x) => x.workerId)).size === vehicles.length,
    "Choose distinct workers.",
  );
  const stops = v.stops.map((input) => {
    const s = data.candidates.find((x) => x.code === input.key);
    requireState(s, "Stop unavailable. Refresh candidates.");
    const kg = input.kg ?? s.kg;
    requireState(kg, "Document missing demand before optimizing.");
    const allowed = vehicles
      .filter(
        (x) =>
          v.demo ||
          (x.wardId === s.wardId && (!s.workerId || x.workerId === s.workerId)),
      )
      .map((x) => x.id);
    return {
      ...s,
      kg,
      allowed,
      note:
        input.note ??
        (s.capacity
          ? "Manual fill percentage × capacity"
          : "Complaint estimate"),
    };
  });
  return { start: depot(v.startId), end: depot(v.endId), vehicles, stops };
}
