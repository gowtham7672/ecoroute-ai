import { Router } from "express";
import { z } from "zod";
import { authorize, fail } from "../middleware/auth.js";
import { query, transaction } from "../repositories/database.js";
import { one, requireState, audit } from "../repositories/collections.js";
import { history, monitored, snapshot } from "../repositories/readings.js";
import { overflow } from "../services/ai.js";
import { id } from "../validators/auth.js";

export const forecasts = Router();
const admin = authorize("ADMIN");
const source = z.enum(["MANUAL", "SIMULATED"]).default("MANUAL");
const observation = z.strictObject({
  fill: z.number().min(0).max(100).multipleOf(0.01),
  area: z.enum(["RESIDENTIAL", "MARKET", "PUBLIC", "COMMERCIAL", "OTHER"]),
  recordedAt: z.iso.datetime().optional(),
});
const send = (res, data) => res.json({ success: true, data });
function unavailable(res) {
  return res.status(503).json({
    success: false,
    error: "Overflow model unavailable. Retry later.",
  });
}
forecasts.get("/model-info", admin, async (req, res) => {
  const data = await overflow();
  return data ? send(res, data) : unavailable(res);
});
forecasts.get("/", authorize("ADMIN", "WORKER"), async (req, res) => {
  const filter = z
    .strictObject({ source, urgent: z.literal("true").optional() })
    .parse(req.query);
  const worker = req.user.role === "WORKER";
  if (worker && filter.source !== "MANUAL") fail(403, "Forbidden");
  const rows = await monitored(filter.source, worker ? req.user.id : null);
  send(
    res,
    filter.urgent
      ? rows.filter((r) => ["HIGH", "CRITICAL"].includes(r.risk))
      : rows,
  );
});
forecasts.get("/:id/history", admin, async (req, res) => {
  const key = id.parse(req.params.id);
  const kind = source.parse(req.query.source);
  await one("SELECT id FROM waste_bins WHERE id=?", [key]);
  send(res, { source: kind, readings: await history(key, kind, 360) });
});
forecasts.post(
  "/:id/readings",
  authorize("ADMIN", "WORKER"),
  async (req, res) => {
    const key = id.parse(req.params.id),
      actor = req.user.id;
    const data = observation.parse(req.body);
    const at = data.recordedAt ? new Date(data.recordedAt) : null;
    if (at && (at.getTime() > Date.now() || at.getUTCFullYear() < 1000))
      fail(400, "Invalid observation time");
    await transaction(async (db) => {
      const bin = await one(
        "SELECT ward_id,status,is_demo,last_collected_at FROM waste_bins WHERE id=? FOR UPDATE",
        [key],
        db,
      );
      if (req.user.role === "WORKER" && bin.is_demo)
        fail(403, "Demonstration bin");
      if (
        req.user.role === "WORKER" &&
        !(
          await query(
            "SELECT id FROM worker_profiles WHERE user_id=? AND ward_id=? FOR SHARE",
            [actor, bin.ward_id],
            db,
          )
        ).length
      )
        fail(403, "Outside assigned ward");
      requireState(bin.status === "ACTIVE", "Bin must be active.");
      const [prev] = await query(
        "SELECT recorded_at FROM bin_readings WHERE bin_id=? AND data_source='MANUAL' ORDER BY recorded_at DESC,id DESC LIMIT 1",
        [key],
        db,
      );
      if (at)
        requireState(
          Math.floor(at.getTime() / 1000) * 1000 >
            Math.max(
              Number(prev?.recorded_at ?? 0),
              Number(bin.last_collected_at ?? 0),
            ),
          "Use a time after the latest reading and collection.",
        );
      await query(
        "UPDATE waste_bins SET current_fill_level=?,fill_source='MANUAL',area_type=? WHERE id=?",
        [data.fill, data.area, key],
        db,
      );
      const result = await snapshot(db, key, actor, false, at);
      await audit(db, actor, "MANUAL_READING", "bin_readings", result.insertId);
    });
    send(res.status(201), { binId: key, source: "MANUAL" });
  },
);

async function generate(req, res) {
  const { source: kind } = z.strictObject({ source }).parse(req.body ?? {});
  const key = req.params.id ? id.parse(req.params.id) : null;
  const rows = (await monitored(kind)).filter((r) => !key || r.id === key);
  if (key && !rows.length) fail(404, "Active bin unavailable");
  const results = [];
  for (let start = 0; start < rows.length; start += 100) {
    const bins = [];
    for (const row of rows.slice(start, start + 100)) {
      const readings = row.readingId ? await history(row.id, kind) : [];
      // A second reading at the same timestamp supersedes the previous value.
      const unique = new Map(readings.map((r) => [+r.at, r]));
      const series = [...unique.values()];
      const changed = series.findLastIndex(
        (r) => r.capacity !== Number(row.capacity) || r.area !== row.area,
      );
      const points = series.slice(changed + 1);
      bins.push({
        binId: row.id,
        source: kind,
        history: points.map(({ id, ...rest }) => rest),
      });
    }
    const response = await overflow(bins);
    if (!response) return unavailable(res);
    await transaction(async (db) => {
      for (const [i, r] of response.results.entries()) {
        const row = rows[start + i];
        if (r.status === "OK") {
          const current = await one(
            "SELECT status,capacity_kg,area_type,current_fill_level FROM waste_bins WHERE id=? FOR UPDATE",
            [row.id],
            db,
          );
          const latest = await one(
            "SELECT id FROM bin_readings WHERE bin_id=? AND data_source=? ORDER BY recorded_at DESC,id DESC LIMIT 1",
            [row.id, kind],
            db,
          );
          requireState(
            current.status === "ACTIVE" &&
              latest.id === row.readingId &&
              (kind === "SIMULATED" ||
                (Number(current.capacity_kg) === Number(row.capacity) &&
                  current.area_type === row.area &&
                  current.current_fill_level != null)),
            "Bin changed. Refresh and retry.",
          );
          for (const p of r.predictions) {
            await query(
              `INSERT INTO bin_predictions(bin_id,reading_id,predicted_fill_level,prediction_target_at,model_version,data_source,created_at,horizon_hours,risk_level,training_source)
        VALUES(?,?,?,?,?,?,?,?,?,?)`,
              [
                row.id,
                row.readingId,
                p.fill,
                new Date(p.target),
                response.version,
                kind,
                new Date(response.generatedAt),
                p.horizon,
                p.risk,
                response.trainingSource,
              ],
              db,
            );
          }
          await audit(
            db,
            req.user.id,
            "OVERFLOW_FORECAST",
            "waste_bins",
            row.id,
          );
        }
        results.push({
          ...r,
          version: response.version,
          generatedAt: response.generatedAt,
          trainingSource: response.trainingSource,
        });
      }
    });
  }
  send(res, results);
}
forecasts.post("/batch", admin, generate);
forecasts.post("/:id/forecast", admin, generate);
