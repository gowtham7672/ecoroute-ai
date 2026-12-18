import assert from "node:assert/strict";
import test from "node:test";
import {
  level,
  scoreFactors,
  calculate,
  hotspotRisk,
} from "./src/services/priority.js";
test("priority thresholds and hotspot risk", () => {
  assert.deepEqual([0, 39.99, 40, 59.99, 60, 79.99, 80, 100].map(level), [
    "LOW",
    "LOW",
    "MEDIUM",
    "MEDIUM",
    "HIGH",
    "HIGH",
    "CRITICAL",
    "CRITICAL",
  ]);
  assert.deepEqual(hotspotRisk({ count: 10, days7: 5, active: 8 }), {
    risk: "CRITICAL",
    score: 100,
  });
});
test("known factors, partial information and zero availability", () => {
  const s = scoreFactors({
    quantity: 80,
    overflow: 90,
    frequency: 40,
    location: 50,
    waiting: 100,
  });
  assert.equal(s.score, 73);
  assert.equal(s.incomplete, false);
  const p = scoreFactors({ waiting: 50, frequency: 0 });
  assert.equal(p.score, 20);
  assert.equal(p.coverage, 25);
  assert.deepEqual(p.missing, ["quantity", "overflow", "location"]);
  assert.equal(scoreFactors({}).score, null);
});
test("only same-ward nearby bins, other complaints and explicit categories contribute", () => {
  const row = {
    id: 1,
    wardId: 2,
    latitude: 17,
    longitude: 78,
    locationType: "OTHER",
    createdAt: new Date(0),
  };
  const now = new Date(72 * 3600000);
  const s = calculate(
    row,
    [row, { ...row, id: 2 }, { ...row, id: 3, latitude: 18 }],
    [
      { ...row, wardId: 3, peak: 100 },
      { ...row, latitude: 18, peak: 90 },
      { ...row, peak: 70 },
    ],
    { kg: 125, category: "SCHOOL" },
    { SCHOOL: 90 },
    now,
  );
  assert.deepEqual(s.factors, {
    quantity: 100,
    overflow: 70,
    frequency: 20,
    location: 90,
    waiting: 100,
  });
  assert.equal(calculate(row, [], [], {}, {}, now).factors.location, null);
});
