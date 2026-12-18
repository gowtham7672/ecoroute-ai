import test from "node:test";
import assert from "node:assert/strict";
import { hamming, haversine, bestMatch } from "./src/services/similarity.js";
const limits = {
  DUPLICATE_HASH_DISTANCE: 8,
  DUPLICATE_RADIUS_M: 100,
  DUPLICATE_WINDOW_HOURS: 24,
};
const a = {
  id: 1,
  latitude: 0,
  longitude: 0,
  created_at: new Date(0),
  images: [{ id: 1, hash: "0000000000000000" }],
};
const b = {
  ...a,
  id: 2,
  latitude: 0.00089,
  created_at: new Date(86400000),
  images: [{ id: 2, hash: "ff00000000000000" }],
};
test("64-bit hash, multiple photos and inclusive cutoffs", () => {
  assert.equal(hamming("ffffffffffffffff", "0000000000000000"), 64);
  assert.equal(bestMatch(a, b, limits).distance, 8);
  assert.equal(
    bestMatch(
      a,
      { ...b, images: [...b.images, { id: 3, hash: a.images[0].hash }] },
      limits,
    ).matchedImage,
    3,
  );
  assert.equal(
    bestMatch(a, b, { ...limits, DUPLICATE_RADIUS_M: haversine(a, b) }).seconds,
    86400,
  );
});
test("all three conditions are required", () => {
  for (const edit of [
    { latitude: 0.00091 },
    { created_at: new Date(86401000) },
    { id: 1 },
    { images: [{ hash: "ff10000000000000" }] },
  ])
    assert.equal(bestMatch(a, { ...b, ...edit }, limits), null);
  assert.ok(
    haversine({ ...a, longitude: 179.9999 }, { ...a, longitude: -179.9999 }) <
      23,
  );
});

test(
  "live authenticated pHash and compare through the service",
  { skip: process.env.TEST_DUPLICATES !== "1" },
  async () => {
    const { imageHash } = await import("./src/services/ai.js");
    const { env } = await import("./src/config/env.js");
    const sharp = (await import("sharp")).default;
    const axios = (await import("axios")).default;
    const path = "../ai-service/garbage.png";
    const first = await imageHash(
      await sharp(path).webp({ quality: 85 }).toBuffer(),
    );
    const second = await imageHash(
      await sharp(path).resize(480).webp({ quality: 85 }).toBuffer(),
    );
    const { data } = await axios.post(
      env.AI_SERVICE_URL + "/api/v1/duplicates/compare",
      { hash1: first, hash2: second },
      {
        headers: { Authorization: "Bearer " + env.AI_SERVICE_TOKEN },
        maxRedirects: 0,
        timeout: 8000,
      },
    );
    assert.equal(data.distance, hamming(first, second));
    console.log("Resized photo Hamming distance", data.distance);
  },
);
