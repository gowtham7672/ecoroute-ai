import { query, transaction } from "../src/repositories/database.js";
export function seed() {
  return transaction(async (db) => {
    const run = (sql, args) => query(sql, args, db);
    for (let i = 1; i <= 5; i++) {
      const code = "DEMO-" + i,
        lat = 17.38 + i * 0.01,
        lon = 78.45 + i * 0.005;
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
            lat + j * 0.001,
            lon + j * 0.002,
            j === 1 ? "DRY" : "WET",
          ],
        );
      if (i <= 3)
        await run(
          "INSERT INTO vehicles(registration_number,vehicle_type,capacity_kg,status,is_demo) VALUES(?,'Demo truck',?,'AVAILABLE',1) ON DUPLICATE KEY UPDATE id=id",
          [code, 1500 + i * 500],
        );
    }
  });
}
