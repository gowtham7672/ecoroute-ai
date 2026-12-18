import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import "dotenv/config";

test(
  "live FastAPI multipart inference",
  { skip: process.env.TEST_VISION !== "1" },
  async () => {
    const { analyze } = await import("./src/services/ai.js");
    const size = { width: 128, height: 96 };
    const bytes = await sharp({
      create: { ...size, channels: 3, background: "white" },
    })
      .webp()
      .toBuffer();
    const result = await analyze(bytes, { ...size, location_type: "OTHER" });
    assert.equal(result.detections.length, result.detection_count);
    assert.equal(result.assessment.suspected_dumping, false);
  },
);
