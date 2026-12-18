import { query, transaction } from "../src/repositories/database.js";
// Road reference points © OpenStreetMap contributors (ODbL). See docs/FINAL-REPORT.md.
// These are illustrative locations only, never confirmed bin sites.
export const demoRoads = [
  [
    [17.3898072, 78.4596524],
    [17.3892643, 78.4570554],
  ],
  [
    [17.3932289, 78.4494725],
    [17.3954624, 78.4466785],
  ],
  [
    [17.4025097, 78.4437757],
    [17.4039133, 78.4443304],
  ],
  [
    [17.4137664, 78.4418801],
    [17.4143732, 78.4442918],
  ],
  [
    [17.428868, 78.4428822],
    [17.4267413, 78.443993],
  ],
];

export async function correctDemoLocations(db) {
  for (const [index, pair] of demoRoads.entries()) {
    const code = "DEMO-" + (index + 1);
    for (const [offset, point] of pair.entries()) {
      await query(
        `UPDATE waste_bins b JOIN wards w ON w.id=b.ward_id
        SET b.latitude=?,b.longitude=?
        WHERE b.bin_code=? AND b.is_demo=1 AND w.ward_code=? AND w.is_demo=1
        AND (b.latitude<>? OR b.longitude<>?)`,
        [...point, code + "-" + (offset + 1), code, ...point],
        db,
      );
    }
    await query(
      "UPDATE wards SET latitude=?,longitude=? WHERE ward_code=? AND is_demo=1 AND (latitude<>? OR longitude<>?)",
      [...pair[0], code, ...pair[0]],
      db,
    );
  }
}
export function seed() {
  return transaction(async (db) => {
    const run = (sql, args) => query(sql, args, db);
    for (let i = 1; i <= 5; i++) {
      const code = "DEMO-" + i,
        [lat, lon] = demoRoads[i - 1][0];
      await run(
        "INSERT INTO wards(ward_code,name,latitude,longitude,population_estimate,is_demo) VALUES(?,?,?,?,?,1) ON DUPLICATE KEY UPDATE id=id",
        [code, "Demo Ward " + i, lat, lon, 12000 + i * 500],
      );
      const [ward] = await run(
        "SELECT id FROM wards WHERE ward_code=? AND is_demo=1",
        [code],
      );
      if (!ward) throw Error("Ward conflict");
      for (const j of [1, 2])
        await run(
          "INSERT INTO waste_bins(bin_code,name,ward_id,latitude,longitude,capacity_kg,waste_type,status,is_demo) VALUES(?,?,?,?,?,200,?,'ACTIVE',1) ON DUPLICATE KEY UPDATE id=id",
          [
            code + "-" + j,
            "Demo virtual bin " + i + "-" + j,
            ward.id,
            ...demoRoads[i - 1][j - 1],
            j === 1 ? "DRY" : "WET",
          ],
        );
      if (i <= 3)
        await run(
          "INSERT INTO vehicles(registration_number,vehicle_type,capacity_kg,status,is_demo) VALUES(?,'Demo truck',?,'AVAILABLE',1) ON DUPLICATE KEY UPDATE id=id",
          [code, 1500 + i * 500],
        );
    }
    await correctDemoLocations(db);
  });
}
