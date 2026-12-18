import axios from "axios";
import { env } from "../config/env.js";

const client = axios.create({
  baseURL: env.AI_SERVICE_URL,
  timeout: env.AI_SERVICE_TIMEOUT_MS,
  maxRedirects: 0,
});
export async function checkAI() {
  const { data } = await client.get("/health");
  if (data?.status !== "ok" || !data.service)
    throw new Error("Unexpected health response");
}

import { z } from "zod";
const classes = new Map([
  [39, "bottle"],
  [41, "cup"],
]);
const labels = [...classes.values()];
const unit = z.number().min(0).max(1),
  coordinate = z.number().nonnegative();
const response = z.object({
  success: z.literal(true),
  model: z.object({
    name: z.string().regex(/^[\w-][\w./-]{0,119}$/),
    version: z.string().regex(/^[\w.-]{1,120}$/),
    device: z.string().max(30),
    sha256: z.literal(
      "0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1",
    ),
  }),
  processing_time_ms: z.number().int().nonnegative(),
  detection_count: z.number().int(),
  detections: z
    .array(
      z.object({
        class_id: z.number().int(),
        class_name: z.enum(labels),
        waste_category: z.null(),
        confidence: unit,
        bounding_box: z.object({
          x1: coordinate,
          x2: coordinate,
          y1: coordinate,
          y2: coordinate,
        }),
      }),
    )
    .max(100),
  assessment: z.object({
    visible_waste_count: z.number().int().min(0).max(100),
    accumulation_evidence: z.boolean(),
    suspected_dumping: z.boolean(),
    requires_admin_review: z.boolean(),
    suspicion_level: z.enum(["POSSIBLE", "UNCERTAIN"]),
    evidence_score: z.number().int().min(0).max(4),
    explanation: z.string().min(1).max(500),
  }),
});
export async function analyze(bytes, row) {
  if (!env.AI_SERVICE_TOKEN || !bytes.length || bytes.length > 5242880)
    throw Error("Analysis unavailable");
  const body = new FormData();
  body.append("image", new Blob([bytes], { type: "image/webp" }), "photo.webp");
  body.append("location_type", row.location_type);
  const { data } = await client.post("/api/v1/vision/analyze-dumping", body, {
    headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
    maxContentLength: 128000,
  });
  const result = response.parse(data);
  if (
    result.detection_count !== result.detections.length ||
    (result.assessment.suspected_dumping &&
      !result.assessment.requires_admin_review)
  )
    throw Error();
  for (const d of result.detections) {
    const { x1, x2, y1, y2 } = d.bounding_box;
    if (
      classes.get(d.class_id) !== d.class_name ||
      !(x1 < x2 && x2 <= row.width && y1 < y2 && y2 <= row.height)
    )
      throw Error();
  }
  return result;
}

export async function imageHash(bytes) {
  if (!env.AI_SERVICE_TOKEN || !bytes.length || bytes.length > 5242880)
    throw Error("Hash unavailable");
  const body = new FormData();
  body.append("image", new Blob([bytes], { type: "image/webp" }), "photo.webp");
  const { data } = await client.post("/api/v1/duplicates/hash", body, {
    headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
    timeout: Math.min(env.AI_SERVICE_TIMEOUT_MS, 8000),
    maxContentLength: 1024,
  });
  return z
    .string()
    .regex(/^[0-9a-f]{16}$/)
    .parse(data?.hash);
}

const metric = z.object({
  samples: z.number().int().positive(),
  mae: z.number().nonnegative(),
  rmse: z.number().nonnegative(),
  r2: z.number().max(1),
});
const version = z.string().regex(/^[\w.-]{1,120}$/);
const simulated = z.literal("SIMULATED");
const infoSchema = z.object({
  version,
  trainingSource: simulated,
  thresholds: z.tuple([z.number(), z.number(), z.number()]),
  metrics: z.object({ 24: metric, 48: metric }),
});
const forecastSchema = z.object({
  version,
  trainingSource: simulated,
  generatedAt: z.iso.datetime({ offset: true }),
  results: z
    .array(
      z.object({
        binId: z.number().int().positive(),
        source: z.enum(["SIMULATED", "MANUAL"]),
        status: z.enum(["INSUFFICIENT_HISTORY", "OK"]),
        predictions: z
          .array(
            z.object({
              horizon: z.union([z.literal(24), z.literal(48)]),
              fill: z.number().min(0).max(100),
              risk: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
              target: z.iso.datetime({ offset: true }),
            }),
          )
          .max(2),
      }),
    )
    .max(100),
});

export async function overflow(bins) {
  try {
    if (!env.AI_SERVICE_TOKEN) throw Error();
    const url = "/api/v1/predictions/";
    const options = {
      headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
      maxContentLength: 131072,
    };
    if (!bins)
      return infoSchema.parse(
        (await client.get(url + "model-info", options)).data,
      );
    const single = bins.length === 1;
    const { data } = await client.post(
      url + (single ? "overflow" : "overflow/batch"),
      single ? bins[0] : { bins },
      options,
    );
    const parsed = forecastSchema.parse(data);
    if (parsed.results.length !== bins.length) throw Error();
    for (const [i, r] of parsed.results.entries()) {
      const b = bins[i],
        last = b.history.at(-1);
      if (
        r.binId !== b.binId ||
        r.source !== b.source ||
        r.predictions.length !== (r.status === "OK" ? 2 : 0)
      )
        throw Error();
      for (const [j, p] of r.predictions.entries()) {
        if (
          p.horizon !== 24 * (j + 1) ||
          p.fill < last.fill ||
          Date.parse(p.target) !== last.at.getTime() + 3600000 * p.horizon
        )
          throw Error();
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

const count = z.number().int().min(0).max(2000);
const cluster = z.object({
  identifier: z.string().regex(/^H\d{1,4}$/),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radius: z.number().nonnegative(),
  ids: z.array(z.number().int().positive()).min(2).max(2000),
  wards: z.array(z.number().int().positive()).min(1),
  count,
  active: count,
  resolved: count,
  last: z.iso.datetime({ offset: true }),
  knownKg: z.number().nonnegative().nullable(),
  weighted: count,
  estimates: count,
  days7: count,
  days30: count,
  days90: count,
  previous7: count,
  recurring: z.boolean(),
  trend: z.enum(["STABLE", "INCREASING", "DECREASING"]),
});
const analysis = z.object({
  version: z.literal("dbscan-haversine-v1"),
  analyzed: count,
  noise: count,
  clusters: z.array(cluster).max(1000),
});
export async function clusterComplaints(input) {
  try {
    if (!env.AI_SERVICE_TOKEN) return null;
    const { data } = await client.post("/api/v1/hotspots/analyze", input, {
      headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
      maxContentLength: 2000000,
    });
    const run = analysis.parse(data);
    const unseen = new Set(
      input.complaints.filter((p) => p.at >= input.start).map((p) => p.id),
    );
    if (unseen.size !== run.analyzed) return null;
    for (const c of run.clusters) {
      if (
        c.ids.length !== c.count ||
        c.active + c.resolved !== c.count ||
        c.count < input.minSamples ||
        !c.ids.every((id) => unseen.delete(id))
      )
        return null;
    }
    return unseen.size === run.noise ? run : null;
  } catch {
    return null;
  }
}

const distanceKind = z.enum(["HAVERSINE_ESTIMATE", "ROAD_NETWORK"]);
const routeMetric = z.number().nonnegative();
const routeResult = z.object({
  solverLimitSeconds: z.number().int().min(1).max(10),
  status: z.enum(["SOLVED", "PARTIAL", "UNASSIGNED"]),
  source: distanceKind,
  solverMs: routeMetric,
  metres: routeMetric,
  durationSeconds: routeMetric,
  kg: routeMetric,
  baselineMetres: routeMetric.nullable(),
  savedMetres: z.number().nullable(),
  routes: z.array(
    z.object({
      vehicleId: z.number().int(),
      keys: z.array(z.string()).min(1),
      kg: routeMetric,
      utilization: routeMetric.max(100),
      metres: routeMetric,
      referenceMetres: routeMetric,
      durationSeconds: routeMetric,
      geometrySource: distanceKind,
      geometry: z
        .array(
          z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]),
        )
        .min(2)
        .max(10000),
    }),
  ),
  unassigned: z.array(
    z.object({ key: z.string(), reason: z.string().max(80) }),
  ),
});
export async function optimize(data, serviceMinutes) {
  const point = ({ latitude, longitude }) => ({
    latitude: +latitude,
    longitude: +longitude,
  });
  const body = {
    start: point(data.start),
    end: point(data.end),
    vehicles: data.vehicles.map(({ id, capacity }) => ({ id, capacity })),
    stops: data.stops.map(
      ({ code, kg, allowed, priority, score, ...coords }) => ({
        key: code,
        kg,
        allowed,
        priority,
        score,
        ...point(coords),
      }),
    ),
    serviceMinutes,
  };
  try {
    if (!env.AI_SERVICE_TOKEN) return null;
    const res = await client.post("/api/v1/routes/optimize", body, {
      headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
      maxContentLength: 4000000,
    });
    const result = routeResult.parse(res.data);
    const pending = new Map(body.stops.map((s) => [s.key, s]));
    const fleet = new Map(body.vehicles.map((v) => [v.id, v.capacity]));
    for (const r of result.routes) {
      const cap = fleet.get(r.vehicleId);
      if (!fleet.delete(r.vehicleId)) return null;
      let grams = 0;
      for (const key of r.keys) {
        const stop = pending.get(key);
        if (!stop?.allowed.includes(r.vehicleId)) return null;
        pending.delete(key);
        grams += Math.round(stop.kg * 1000);
      }
      if (grams !== Math.round(r.kg * 1000) || grams > Math.round(cap * 1000))
        return null;
    }
    for (const s of result.unassigned) if (!pending.delete(s.key)) return null;
    return pending.size ? null : result;
  } catch {
    return null;
  }
}
