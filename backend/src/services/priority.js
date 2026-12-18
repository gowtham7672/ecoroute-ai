import { haversine } from "./similarity.js";

export const weights = {
  quantity: 25,
  overflow: 30,
  frequency: 15,
  location: 20,
  waiting: 10,
};
const round = (x) => Math.round(x * 100) / 100;
export const level = (score) =>
  score >= 80
    ? "CRITICAL"
    : score >= 60
      ? "HIGH"
      : score >= 40
        ? "MEDIUM"
        : "LOW";
export function hotspotRisk(c) {
  const score = round(
    40 * Math.min(1, c.count / 10) +
      30 * Math.min(1, c.days7 / 3) +
      30 * Math.min(1, c.active / 5),
  );
  return { score, risk: level(score) };
}

export function scoreFactors(factors) {
  const missing = Object.keys(weights).filter((k) => factors[k] == null);
  const available = Object.keys(weights).filter((k) => factors[k] != null);
  const coverage = available.reduce((s, k) => s + weights[k], 0);
  const score = coverage
    ? round(
        available.reduce((s, k) => s + weights[k] * factors[k], 0) / coverage,
      )
    : null;
  const explanation = coverage
    ? available
        .map((k) => k + " " + factors[k] + " × " + weights[k] + "/" + coverage)
        .join(" + ") +
      " = " +
      score +
      (missing.length
        ? ". Missing " + missing.join(", ") + ". Available weights rescaled."
        : ". All factors available.")
    : "No factors available.";
  return {
    score,
    level: score === null ? null : level(score),
    incomplete: !!missing.length,
    missing,
    coverage,
    factors,
    weights,
    explanation,
  };
}

export function calculate(row, nearby, bins, inputs, importance, now) {
  const count = nearby.filter(
    (r) => r.id !== row.id && haversine(row, r) <= 250,
  ).length;
  const bin = bins
    .filter((b) => b.wardId === row.wardId && haversine(row, b) <= 250)
    .sort((a, b) => b.peak - a.peak || a.id - b.id)[0];
  const category =
    inputs.category ??
    {
      STREET: "PUBLIC_ROAD",
      RESIDENTIAL: "RESIDENTIAL",
      PUBLIC_SPACE: "PUBLIC_SPACE",
    }[row.locationType] ??
    null;
  const hours = Math.max(0, (now - row.createdAt) / 3600000);
  const factors = {
    quantity: inputs.kg == null ? null : round(Math.min(100, inputs.kg)),
    overflow: bin ? Number(bin.peak) : null,
    frequency: Math.min(100, count * 20),
    location: importance[category] ?? null,
    waiting: round(100 * Math.min(1, hours / 72)),
  };
  return {
    ...scoreFactors(factors),
    inputs,
    category,
    count,
    hours: round(hours),
    binId: bin?.id ?? null,
    overflowTraining: bin ? "SIMULATED" : null,
    version: "weighted-v1",
  };
}
