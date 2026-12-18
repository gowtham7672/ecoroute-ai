import { group, windowFor, num } from "./shared.js";
const risks = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export async function bins({ read, scope, demo, period }) {
  const source = demo ? "SIMULATED" : "MANUAL";
  const criteria = "b.is_demo=? AND (? IS NULL OR w.id=?)";
  const rows = await read(
    `SELECT b.id binId,w.id wardId,w.name ward,r.fill_level fillPct,r.recorded_at readingAt,
 p.horizon_hours horizon,p.predicted_fill_level forecast,p.prediction_target_at target,p.risk_level risk
 FROM waste_bins b JOIN wards w ON w.id=b.ward_id
 LEFT JOIN bin_readings r ON r.id=(SELECT i.id FROM bin_readings i WHERE i.bin_id=b.id AND i.data_source=? ORDER BY i.recorded_at DESC,i.id DESC LIMIT 1)
 AND (? OR (b.current_fill_level=r.fill_level AND b.area_type=r.area_type AND b.capacity_kg=r.capacity_kg AND b.fill_source IN ('MANUAL','COLLECTION')))
 LEFT JOIN bin_predictions p ON p.bin_id=b.id AND p.reading_id=r.id AND p.data_source=? AND p.horizon_hours IN (24,48)
 AND p.id=(SELECT MAX(q.id) FROM bin_predictions q WHERE q.reading_id=r.id AND q.horizon_hours=p.horizon_hours AND q.data_source=r.data_source)
 AND (? OR (p.prediction_target_at>UTC_TIMESTAMP() AND b.fill_source='MANUAL' AND (b.last_collected_at IS NULL OR r.recorded_at>b.last_collected_at)))
 WHERE b.status='ACTIVE' AND ${criteria} ORDER BY b.id`,
    [source, demo, source, demo, ...scope],
  );
  const map = new Map();
  for (const { horizon, forecast, risk, target, ...r } of rows) {
    const item = map.get(r.binId) ?? {
      ...r,
      fillPct: num(r.fillPct),
      forecast24Pct: null,
      risk24: null,
      target24: null,
      forecast48Pct: null,
      risk48: null,
      target48: null,
      risk: null,
    };
    if (horizon) {
      item["forecast" + horizon + "Pct"] = num(forecast);
      item["target" + horizon] = target;
      item["risk" + horizon] = risk;
      if (risks.indexOf(risk) > risks.indexOf(item.risk)) item.risk = risk;
    }
    map.set(r.binId, item);
  }
  const readings = [...map.values()];
  const counts = (items) => ({
    activeBins: items.length,
    missingReadings: items.filter((r) => r.fillPct == null).length,
    highOrCritical: items.filter((r) => ["HIGH", "CRITICAL"].includes(r.risk))
      .length,
    withoutForecast: items.filter((r) => !r.risk).length,
  });
  const history = await read(
    `SELECT DATE_FORMAT(r.recorded_at,'%Y-%m-%d') day,COUNT(*) readings,AVG(r.fill_level) meanFillPct, SUM(r.is_collection) collections FROM waste_bins b JOIN wards w ON w.id=b.ward_id JOIN bin_readings r ON r.bin_id=b.id WHERE ${criteria} AND r.data_source=? AND ${windowFor("r.recorded_at")} GROUP BY day ORDER BY day`,
    [...scope, source, ...period],
  );
  const bands = ["0–<25", "25–<50", "50–<75", "75–100"];
  return {
    summary: counts(readings),
    readings,
    fill: bands.map((band, i) => ({
      band,
      bins: readings.filter(
        (r) =>
          r.fillPct != null && Math.min(3, Math.floor(r.fillPct / 25)) === i,
      ).length,
    })),
    risks: risks.map((risk) => ({
      risk,
      bins: readings.filter((r) => r.risk === risk).length,
    })),
    wards: group(readings, "wardId", (items) => ({
      ward: items[0].ward,
      ...counts(items),
      ...Object.fromEntries(
        risks.map((level) => [
          level,
          items.filter((r) => r.risk === level).length,
        ]),
      ),
    })),
    history: history.map((r) => ({
      ...r,
      meanFillPct: num(r.meanFillPct),
      collections: +r.collections,
    })),
  };
}
