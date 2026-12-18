import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { authorize, fail } from "../middleware/auth.js";
import { transaction, query } from "../repositories/database.js";
import { audit, one } from "../repositories/collections.js";
import { clusterComplaints } from "../services/ai.js";
import { hotspotRisk } from "../services/priority.js";
import { id } from "../validators/auth.js";

export const hotspots = Router();
hotspots.use(authorize("ADMIN"));
const day = 86400000;
const defaults = {
  days: env.HOTSPOT_DAYS,
  epsMetres: env.HOTSPOT_EPS_M,
  minSamples: env.HOTSPOT_MIN_SAMPLES,
};
const params = z.strictObject({
  wardId: id.optional(),
  days: z.number().int().min(1).max(90).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  epsMetres: z.number().int().min(1).max(5000).default(defaults.epsMetres),
  minSamples: z.number().int().min(2).max(100).default(defaults.minSamples),
});
const filters = z.strictObject({
  wardId: id.optional(),
  risk: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
});
const send = (res, data) => res.json({ success: true, data });

async function view(key, filter = {}) {
  const [run] = await query(
    `SELECT id,ward_id wardId,started_at start,ended_at end,created_at createdAt,eps_metres epsMetres,min_samples minSamples,
 analyzed_count analyzed,noise_count noise,version,data_source source FROM hotspot_runs WHERE ${key ? "id=?" : "1"} ORDER BY id DESC LIMIT 1`,
    key ? [key] : [],
  );
  if (!run) return { defaults, run: null, clusters: [] };
  const rows = await query(
    "SELECT id,properties FROM waste_hotspots WHERE run_id=? ORDER BY risk_score DESC,id",
    [run.id],
  );
  const clusters = rows
    .map((r) => ({ id: r.id, ...r.properties }))
    .filter(
      (c) =>
        (!filter.risk || filter.risk === c.risk) &&
        (!filter.wardId || c.wards.includes(filter.wardId)),
    );
  return { defaults, run, clusters };
}
hotspots.get("/latest", async (req, res) =>
  send(res, await view(null, filters.parse(req.query))),
);
hotspots.get("/:id/complaints", async (req, res) => {
  const key = id.parse(req.params.id);
  await one("SELECT id FROM waste_hotspots WHERE id=? AND run_id IS NOT NULL", [
    key,
  ]);
  send(
    res,
    await query(
      `SELECT c.id,c.complaint_number number,c.title,c.created_at createdAt,c.status,w.name ward
 FROM hotspot_members m JOIN complaints c ON c.id=m.complaint_id JOIN wards w ON w.id=c.ward_id
 WHERE m.hotspot_id=? ORDER BY c.created_at DESC`,
      [key],
    ),
  );
});
hotspots.post("/analyze", async (req, res) => {
  const v = params.parse(req.body);
  if (!!v.from !== !!v.to || (v.from && v.days))
    fail(400, "Provide a period or both dates.");
  const now = Date.now();
  const cutoff = Math.floor(now / 1000) * 1000 + 1000;
  const requestedEnd = v.to ? Date.parse(v.to) + day : cutoff;
  const end = new Date(Math.min(requestedEnd, cutoff));
  const start = new Date(
    v.from ? Date.parse(v.from) : +end - (v.days ?? defaults.days) * day,
  );
  if (
    start >= end ||
    end - start > 90 * day ||
    requestedEnd > Math.ceil(now / day) * day ||
    start.getUTCFullYear() < 1000
  )
    fail(400, "Select 1–90 days ending no later than today (UTC).");
  if (v.wardId) await one("SELECT id FROM wards WHERE id=?", [v.wardId]);
  const rows = await query(
    `SELECT c.id,c.ward_id wardId,c.latitude,c.longitude,c.created_at atTime,c.status,
 (SELECT SUM(t.collected_waste_kg) FROM collection_tasks t WHERE t.complaint_id=c.id AND t.status='COMPLETED') collected,
 c.estimated_waste_kg estimate FROM complaints c WHERE c.duplicate_of_id IS NULL
 AND c.status IN ('OPEN','VERIFIED','ASSIGNED','IN_PROGRESS','RESOLVED')
 AND c.latitude BETWEEN -90 AND 90 AND c.longitude BETWEEN -180 AND 180
 AND c.created_at>=? AND c.created_at<? AND (? IS NULL OR c.ward_id=?) ORDER BY c.id LIMIT 2001`,
    [new Date(end - 90 * day), end, v.wardId ?? null, v.wardId ?? null],
  );
  if (rows.length > 2000)
    fail(
      422,
      "More than 2,000 reports in the 90-day context. Select a smaller ward.",
    );
  const complaints = rows.map((r) => ({
    id: r.id,
    wardId: r.wardId,
    latitude: +r.latitude,
    longitude: +r.longitude,
    at: r.atTime,
    status: r.status,
    kg:
      r.collected != null
        ? +r.collected
        : r.estimate != null
          ? +r.estimate
          : null,
    estimated: r.collected == null && r.estimate != null,
  }));
  const result = await clusterComplaints({
    start,
    end,
    epsMetres: v.epsMetres,
    minSamples: v.minSamples,
    complaints,
  });
  if (!result)
    return res
      .status(503)
      .json({
        success: false,
        error: "Hotspot analysis unavailable. Previous results are unchanged.",
      });
  const source = env.NODE_ENV === "test" ? "SIMULATED" : "OBSERVED";
  const key = await transaction(async (db) => {
    const run = await query(
      `INSERT INTO hotspot_runs(actor_id,ward_id,started_at,ended_at,eps_metres,min_samples,analyzed_count,noise_count,version,data_source)
 VALUES(?,?,?,?,?,?,?,?,?,?)`,
      [
        req.user.id,
        v.wardId ?? null,
        start,
        end,
        v.epsMetres,
        v.minSamples,
        result.analyzed,
        result.noise,
        result.version,
        source,
      ],
      db,
    );
    const wardById = new Map(rows.map((r) => [r.id, r.wardId]));
    for (const { ids, ...c } of result.clusters) {
      const totals = new Map();
      for (const id of ids) {
        const ward = wardById.get(id);
        totals.set(ward, (totals.get(ward) ?? 0) + 1);
      }
      const wards = [...totals]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .map(([ward]) => ward);
      const risk = hotspotRisk(c);
      const saved = await query(
        `INSERT INTO waste_hotspots(run_id,ward_id,cluster_identifier,latitude,longitude,radius_m,complaint_count,risk_score,risk_level,analysis_period_start,analysis_period_end,model_version,data_source,properties)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          run.insertId,
          wards[0],
          c.identifier,
          c.latitude,
          c.longitude,
          c.radius,
          c.count,
          risk.score,
          risk.risk,
          start,
          end,
          result.version,
          source,
          JSON.stringify({ ...c, wards, ...risk }),
        ],
        db,
      );
      await db.query(
        "INSERT INTO hotspot_members(hotspot_id,complaint_id) VALUES ?",
        [ids.map((id) => [saved.insertId, id])],
      );
    }
    await audit(
      db,
      req.user.id,
      "ANALYZE_HOTSPOTS",
      "hotspot_runs",
      run.insertId,
    );
    return run.insertId;
  });
  send(res, await view(key));
});
