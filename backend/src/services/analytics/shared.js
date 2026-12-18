import { z } from "zod";
import { fail } from "../../middleware/auth.js";
import { query } from "../../repositories/database.js";
const day = 86400000;
const format = (d) => new Date(d).toISOString().slice(0, 10);
export const reports = [
  "complaints",
  "bins",
  "hotspots",
  "workers",
  "routes",
  "recycling",
  "wards",
];
const schema = z.strictObject({
  days: z.enum(["7", "30", "90"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  wardId: z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(z.number().max(4294967295))
    .optional(),
  mode: z.enum(["operational", "demo"]).default("operational"),
});
export async function context(db, input) {
  const v = schema.parse(input);
  const now = new Date(),
    today = format(now);
  if (!!v.from !== !!v.to || (v.from && v.days))
    fail(400, "Choose a preset or a pair of dates.");
  const from =
      v.from ?? format(Date.parse(today) - (Number(v.days ?? 30) - 1) * day),
    to = v.to ?? today;
  if (
    from > to ||
    to > today ||
    from < "1000-01-01" ||
    Date.parse(to) - Date.parse(from) >= 366 * day
  )
    fail(400, "Select 1–366 UTC calendar days ending no later than today.");
  const ward = v.wardId ?? null,
    demo = v.mode === "demo";
  const read = async (sql, args = [], first = false) => {
    const rows = await query(
      sql + (first ? " LIMIT 1" : " LIMIT 5001"),
      args,
      db,
    );
    if (rows.length > 5000)
      fail(422, "Too many reporting rows. Narrow the dates or choose a ward.");
    return rows;
  };
  const wards = await read(
    "SELECT id,name,is_demo demo FROM wards WHERE (? IS NULL OR id=?) ORDER BY name,id",
    [ward, ward],
  );
  if (ward && !wards.length) fail(400, "Unknown ward.");
  return {
    read,
    wards,
    demo,
    ward,
    now,
    period: [new Date(from), new Date(Date.parse(to) + day)],
    scope: [demo, ward, ward],
    meta: {
      from,
      to,
      mode: v.mode,
      wardId: ward,
      ward: ward ? wards[0].name : "All wards",
      generatedAt: now,
    },
  };
}
export const flags = "w.is_demo=? AND (? IS NULL OR w.id=?)";
export const windowFor = (col) => col + ">=? AND " + col + "<?";
export const num = (v) => (v == null ? null : +Number(v).toFixed(3));
export const rate = (a, b) => (b ? num((100 * a) / b) : null);
export const sum = (rows, key) =>
  rows.reduce((n, r) => n + Number(r[key] ?? 0), 0);
export function group(rows, key, metrics) {
  const map = new Map();
  for (const row of rows) {
    const label = row[key];
    if (!map.has(label)) map.set(label, []);
    map.get(label).push(row);
  }
  return [...map].map(([label, items]) => ({
    [key]: label,
    ...metrics(items),
  }));
}
export function trends(rows, keys, period) {
  const buckets = new Map();
  for (let ms = +period[0]; ms < +period[1]; ms += day)
    buckets.set(format(ms), {
      day: format(ms),
      ...Object.fromEntries(keys.map((k) => [k, 0])),
    });
  for (const r of rows)
    for (const k of keys) buckets.get(r.day)[k] += Number(r[k]);
  const daily = [...buckets.values()];
  const roll = (key) =>
    group(
      daily.map((r) => ({
        ...r,
        [key]:
          key === "month"
            ? r.day.slice(0, 7)
            : format(
                Date.parse(r.day) -
                  ((new Date(r.day).getUTCDay() + 6) % 7) * day,
              ),
      })),
      key,
      (items) => Object.fromEntries(keys.map((k) => [k, num(sum(items, k))])),
    );
  return { daily, weekly: roll("week"), monthly: roll("month") };
}
