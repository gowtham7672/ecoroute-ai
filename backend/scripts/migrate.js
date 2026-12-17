import { readdir, readFile } from "node:fs/promises";
import { pool } from "../src/repositories/database.js";
const dir = new URL("../../database/migrations/", import.meta.url);
export async function migrate() {
  const db = await pool.getConnection();
  try {
    const [[lock]] = await db.query(
      "SELECT GET_LOCK(CONCAT('eco:',MD5(DATABASE())),10) AS acquired",
    );
    if (!lock.acquired) throw Error("Migration lock unavailable");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(filename VARCHAR(255) PRIMARY KEY, applied_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    );
    for (const file of (await readdir(dir))
      .filter((f) => /^\d+.*\.sql$/.test(f))
      .sort()) {
      if (
        (
          await db.execute(
            "SELECT filename FROM schema_migrations WHERE filename=?",
            [file],
          )
        )[0].length
      )
        continue;
      const statements = (await readFile(new URL(file, dir), "utf8"))
        .split(";")
        .filter((s) => s.trim());
      let i = 0;
      try {
        for (const sql of statements) {
          i++;
          await db.query(sql);
        }
        await db.execute("INSERT INTO schema_migrations(filename) VALUES(?)", [
          file,
        ]);
      } catch (e) {
        console.error(file, "statement", i, e.code, "See docs/DATABASE.md");
        throw e;
      }
    }
  } finally {
    db.destroy();
  }
}
