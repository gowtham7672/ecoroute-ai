import { transaction } from "../../repositories/database.js";
import { context, rate } from "./shared.js";
import { complaints } from "./complaints.js";
import { bins } from "./bins.js";
import { workers, recycling, hotspots } from "./operations.js";
import { routes } from "./routes.js";

const services = { complaints, bins, workers, routes, recycling, hotspots };
function compare(ctx, data) {
  const maps = {};
  for (const key of ["complaints", "workers", "bins", "recycling"])
    maps[key] = new Map(data[key].wards.map((r) => [r.wardId, r]));
  const rows = ctx.wards
    .filter(
      (w) =>
        !!w.demo === ctx.demo || Object.values(maps).some((m) => m.has(w.id)),
    )
    .map(({ id, name }) => {
      const c = maps.complaints.get(id),
        t = maps.workers.get(id),
        b = maps.bins.get(id),
        r = maps.recycling.get(id);
      return {
        wardId: id,
        ward: name,
        reports: c?.reports ?? 0,
        resolved: c?.resolved ?? 0,
        resolutionPct: rate(c?.resolved, c?.reports),
        assigned: t?.assigned ?? 0,
        completed: t?.completed ?? 0,
        activeBins: b?.activeBins ?? 0,
        highRiskBins: b?.highOrCritical ?? 0,
        requests: r?.requests ?? 0,
        verifiedKg: r?.verifiedKg ?? null,
      };
    });
  return { comparison: rows };
}
export function dashboard(input, section) {
  return transaction(async (db) => {
    const ctx = await context(db, input);
    const data = { meta: ctx.meta };
    for (const [name, service] of Object.entries(services)) {
      if (
        section === "overview" ||
        section === name ||
        (section === "wards" && !["routes", "hotspots"].includes(name))
      )
        data[name] = await service(ctx);
    }
    if (section === "overview" || section === "wards")
      data.wards = compare(ctx, data);
    return section === "overview"
      ? data
      : { meta: ctx.meta, [section]: data[section] };
  });
}
function cell(v) {
  let value = v instanceof Date ? v.toISOString() : String(v ?? "Unavailable");
  if (typeof v === "string" && /^[\s\x00-\x1f]*[=+@\-＝＋＠－]/u.test(value))
    value = "'" + value;
  return '"' + value.replaceAll('"', '""') + '"';
}
export function csv({ meta, ...sections }) {
  const rows = [
    [
      "Generated UTC",
      "From UTC",
      "Through UTC",
      "Mode",
      "Ward",
      "Report",
      "Table",
      "Row",
      "Metric (units in name)",
      "Value",
    ],
  ];
  for (const [section, tables] of Object.entries(sections))
    for (const [name, items] of Object.entries(tables)) {
      const list = Array.isArray(items) ? items : [items];
      for (const [i, row] of list.entries())
        for (const [key, v] of Object.entries(row)) {
          if (["latitude", "longitude"].includes(key)) continue;
          rows.push([
            meta.generatedAt,
            meta.from,
            meta.to,
            meta.mode,
            meta.ward,
            section,
            name,
            i + 1,
            key,
            v,
          ]);
        }
    }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
