import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
process.loadEnvFile(".env.example");
process.env.JWT_ACCESS_SECRET = (await import("node:crypto"))
  .randomBytes(32)
  .toString("hex");
process.env.AI_SERVICE_URL = "http://127.0.0.1:1";
const { app } = await import("./src/app.js");
const { pool } = await import("./src/repositories/database.js");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
after(async () => {
  server.close();
  await pool.end();
});
for (const [path, status] of [
  ["", 200],
  ["/database", 200],
  ["/database", 503],
  ["/ai", 503],
]) {
  test("health" + path + " " + status, async (t) => {
    t.mock.method(pool, "query", async ({ sql }) => {
      assert.equal(sql, "SELECT 1");
      if (status === 503) throw Error("private details");
    });
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/health" + path,
    );
    assert.equal(response.status, status);
    const body = await response.json();
    assert.equal(body.success, status === 200);
    if (!body.success) assert.doesNotMatch(body.error, /private/);
  });
}
