import { readFile } from "node:fs/promises";
import { z } from "zod";
import { transaction, query, pool } from "../src/repositories/database.js";
import { pathToFileURL } from "node:url";

const sample = z.object({
  code: z.string().regex(/^DEMO-[1-5]-[12]$/),
  source: z.literal("SIMULATED"),
  at: z.iso.datetime({ offset: true }),
  last: z.iso.datetime({ offset: true }).nullable(),
  capacity: z.literal(200),
  fill: z.number().min(0).max(100),
  collection: z.boolean(),
  area: z.enum(["RESIDENTIAL", "COMMERCIAL", "MARKET", "PUBLIC", "OTHER"]),
});

export async function importDemo() {
  const rows = JSON.parse(
    await readFile(
      new URL("../../ai-service/datasets/overflow.json", import.meta.url),
      "utf8",
    ),
  )
    .filter((p) => p.code.startsWith("DEMO-"))
    .map((p) => sample.parse(p));
  if (rows.length !== 3600) throw Error("Generate the 90-day simulation first");
  return transaction(async (db) => {
    const bins = await query(
      "SELECT id,bin_code code FROM waste_bins WHERE is_demo=1 AND capacity_kg=200 FOR SHARE",
      [],
      db,
    );
    let count = 0;
    for (const bin of bins) {
      const points = rows.filter((r) => r.code === bin.code);
      if (!points.length) continue;
      await db.query(
        `INSERT INTO bin_readings(bin_id,fill_level,recorded_at,data_source,capacity_kg,area_type,last_collection_at,is_collection,simulation_key)
      VALUES ? ON DUPLICATE KEY UPDATE id=id`,
        [
          points.map((p) => [
            bin.id,
            p.fill,
            new Date(p.at),
            p.source,
            p.capacity,
            p.area,
            p.last ? new Date(p.last) : null,
            p.collection,
            bin.id + "-" + p.at,
          ]),
        ],
      );
      count += points.length;
    }
    return count;
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log("SIMULATED samples processed:", await importDemo());
  } catch {
    console.error("Check migration, demo bins and generated simulation.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
