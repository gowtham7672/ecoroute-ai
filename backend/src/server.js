import { app } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./repositories/database.js";

const server = app.listen(env.PORT, () =>
  console.log("Express listening on", env.PORT),
);
function shutdown() {
  setTimeout(() => process.exit(1), 15000).unref();
  server.close(async () => {
    await pool.end();
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
