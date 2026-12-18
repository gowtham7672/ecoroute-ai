import { query } from "./database.js";

// Capture the bin attributes as they were at observation time.
export function snapshot(db, key, actor, collection = false, at = null) {
  return query(
    `INSERT INTO bin_readings(bin_id,capacity_kg,area_type,fill_level,recorded_at,last_collection_at,is_collection,recorded_by,data_source)
 SELECT id,capacity_kg,area_type,current_fill_level,IF(?,last_collected_at,COALESCE(?,UTC_TIMESTAMP())),last_collected_at,?,?,'MANUAL'
 FROM waste_bins WHERE id=? AND current_fill_level IS NOT NULL`,
    [collection, at, collection, actor, key],
    db,
  );
}

export async function history(key, source, limit = 12) {
  const rows = await query(
    `SELECT id,recorded_at atTime,capacity_kg+0 capacity,area_type area,
 fill_level+0 fill,last_collection_at lastTime,is_collection collected
 FROM bin_readings WHERE bin_id=? AND data_source=? AND capacity_kg IS NOT NULL
 ORDER BY recorded_at DESC,id DESC LIMIT ?`,
    [key, source, String(limit)],
  );
  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      at: r.atTime,
      capacity: Number(r.capacity),
      area: r.area,
      fill: Number(r.fill),
      last: r.lastTime,
      collection: Boolean(r.collected),
    }));
}

export async function monitored(source, worker = null) {
  const rows = await query(
    `SELECT b.id,b.name,b.bin_code code,b.is_demo demo,b.latitude,b.longitude,COALESCE(r.capacity_kg,b.capacity_kg)+0 capacity,
 COALESCE(r.area_type,b.area_type) area,r.id readingId,r.fill_level+0 fill,r.recorded_at observedAt,
 r.last_collection_at lastCollection
 FROM waste_bins b LEFT JOIN bin_readings r ON r.id=(
 SELECT i.id FROM bin_readings i WHERE i.bin_id=b.id AND i.data_source=? AND i.capacity_kg IS NOT NULL
 ORDER BY i.recorded_at DESC,i.id DESC LIMIT 1)
 AND (?='SIMULATED' OR (b.current_fill_level IS NOT NULL AND r.capacity_kg=b.capacity_kg AND r.area_type=b.area_type))
 WHERE b.status='ACTIVE' AND (?='MANUAL' OR (b.is_demo=1 AND r.id IS NOT NULL))
 AND (? IS NULL OR EXISTS(SELECT 1 FROM worker_profiles w WHERE w.user_id=? AND w.ward_id=b.ward_id))
 ORDER BY b.id`,
    [source, source, source, worker, worker],
  );
  const ids = rows.map((r) => r.readingId).filter(Boolean);
  const latest = ids.length
    ? await query(
        `SELECT p.reading_id readingId,p.horizon_hours horizon,p.risk_level risk,p.predicted_fill_level+0 fill,
 p.prediction_target_at target,p.created_at generatedAt,p.model_version version,p.data_source source,p.training_source trainingSource
 FROM bin_predictions p JOIN (SELECT MAX(id) id FROM bin_predictions WHERE reading_id IN (${ids.map(() => "?")}) GROUP BY reading_id,horizon_hours) latest ON p.id=latest.id ORDER BY horizon_hours`,
        ids,
      )
    : [];
  return rows.map((row) => {
    const predictions = latest.filter((p) => p.readingId === row.readingId);
    const current = predictions.filter(
      (p) => source === "SIMULATED" || p.target > new Date(),
    );
    const peak = current.sort((a, b) => Number(b.fill) - Number(a.fill))[0];
    return { ...row, source, predictions, risk: peak?.risk ?? null };
  });
}
