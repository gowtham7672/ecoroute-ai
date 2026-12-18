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
