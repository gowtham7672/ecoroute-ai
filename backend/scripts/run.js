import { pool } from "../src/repositories/database.js";
import { migrate } from "./migrate.js";
import { seed } from "./seed.js";

const command = process.argv[2];

try {
  if (command === "admin") await (await import("./admin.js")).admin();
  else await { migrate, seed }[command]();

  console.log(command, "complete");
} catch (e) {
  console.error(
    command,
    "failed",
    e.code === "ER_DUP_ENTRY"
      ? "Account already exists, no changes made"
      : e.code || "Check configuration and inputs",
  );

  process.exitCode = 1;
} finally {
  await pool.end();
}
