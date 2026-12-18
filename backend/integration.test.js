import { visionFixture } from "./scripts/vision-fixture.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mysql from "mysql2/promise";
import jwt from "jsonwebtoken";
import request from "supertest";
import "dotenv/config";

test(
  process.env.TEST_ANALYTICS === "1"
    ? "Phase 11 analytics"
    : process.env.TEST_RECYCLING === "1"
      ? "Phase 10 recycling"
      : process.env.TEST_ROUTES === "1"
        ? "Phase 9 routing"
        : process.env.TEST_HOTSPOTS === "1"
          ? "Phase 8 integration"
          : process.env.TEST_BROWSER === "1"
            ? process.env.TEST_OVERFLOW === "1"
              ? "Phase 7 browser workflows"
              : "Phase 4–6 browser workflows"
            : process.env.TEST_OVERFLOW === "1"
              ? "Phase 7 live predictions"
              : "Isolated MySQL workflows",
  { skip: process.env.TEST_MYSQL !== "1" },
  async (t) => {
    const random = () => randomBytes(32).toString("hex");
    const name = "eco_test_" + random().slice(0, 20);
    const uploads = await mkdtemp(join(tmpdir(), "eco-upload-"));
    t.after(() => rm(uploads, { recursive: true, force: true }));
    Object.assign(process.env, {
      DB_NAME: name,
      UPLOAD_DIR: uploads,
      MAX_IMAGE_SIZE_MB: "5",
      JWT_ACCESS_SECRET: random(),
      NODE_ENV: "test",
      PICKUP_DURATION_MINUTES: "30",
      PICKUP_BUFFER_MINUTES: "15",
      ADMIN_NAME: "Test Admin",
      ADMIN_EMAIL: "admin@example.org",
      ADMIN_PASSWORD: "Az1" + random(),
    });
    const live = process.env.TEST_DUPLICATE_FLOW === "1";
    const overflowLive = process.env.TEST_OVERFLOW === "1";
    if (
      process.env.TEST_ROUTES !== "1" &&
      !live &&
      !overflowLive &&
      process.env.TEST_HOTSPOTS !== "1"
    ) {
      t.vision = await visionFixture(t);
      t.vision.enabled = process.env.TEST_BROWSER === "1";
      t.vision.hashEnabled = process.env.TEST_BROWSER === "1";
    }
    const { env } = await import("./src/config/env.js");
    const root = await mysql.createConnection({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
    });
    try {
      await root.query("CREATE DATABASE " + name);
    } catch (error) {
      await root.end();
      throw error;
    }
    const { pool, query } = await import("./src/repositories/database.js");
    t.after(async () => {
      await pool.end();
      try {
        await root.query("DROP DATABASE " + name);
      } finally {
        await root.end();
      }
    });
    const { migrate } = await import("./scripts/migrate.js");
    const { seed } = await import("./scripts/seed.js");
    const { admin } = await import("./scripts/admin.js");
    const { app } = await import("./src/app.js");
    const api = request(app);
    const send = (path, body = {}, token, cookie, method = "post") => {
      const r = api[method]("/api/" + path).set("Origin", env.FRONTEND_URL);
      if (token) r.auth(token, { type: "bearer" });
      if (cookie) r.set("Cookie", cookie);
      return r
        .send(body)
        .expect((res) =>
          assert.doesNotMatch(
            res.text ?? res.body.toString(),
            /password_hash|token_hash|passwordHash|tokenHash/,
          ),
        );
    };
    const get = (path, token) => send(path, {}, token, null, "get");
    const patch = (path, body, token) => send(path, body, token, null, "patch");
    const cookie = (r) => r.headers["set-cookie"][0].split(";")[0];
    const login = async ({ email, password }) =>
      await send("auth/login", { email, password }).expect(200);
    const refresh = (c) => send("auth/refresh", {}, null, c);
    const person = {
      fullName: "Test Citizen",
      email: "Person@example.org",
      password: "Az1" + random(),
    };
    let citizen, manager, worker;
    if (
      process.env.TEST_ANALYTICS === "1" ||
      process.env.TEST_ROUTES === "1" ||
      process.env.TEST_RECYCLING === "1"
    ) {
      await migrate();
      await seed();
      await admin();
      await send("auth/register", person).expect(201);
      const citizen = (await login(person)).body.data;
      const adminToken = (
        await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        })
      ).body.data.accessToken;
      const run =
        process.env.TEST_ANALYTICS === "1"
          ? (await import("./scripts/analytics-checks.js")).analyticsChecks
          : process.env.TEST_RECYCLING === "1"
            ? (await import("./scripts/recycling-checks.js")).recyclingChecks
            : (await import("./scripts/route-checks.js")).routeChecks;
      return run({
        t,
        query,
        send,
        get,
        patch,
        api,
        login,
        person,
        citizen,
        a: adminToken,
        env,
        app,
      });
    }
    if (process.env.TEST_HOTSPOTS === "1") {
      await migrate();
      await seed();
      await admin();
      await send("auth/register", person).expect(201);
      const c = (await login(person)).body.data;
      const a = (
        await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        })
      ).body.data;
      const { fixtures, checks } =
        await import("./scripts/intelligence-checks.js");
      const ids = await fixtures(query, c.user.id);
      if (process.env.TEST_BROWSER === "1")
        return (await import("./scripts/browser-checks.js")).browserChecks(
          app,
          env,
          person,
        );
      return checks({
        query,
        ids,
        a: a.accessToken,
        c: c.accessToken,
        send,
        get,
        patch,
      });
    }
    if (overflowLive && process.env.TEST_BROWSER !== "1") {
      await migrate();
      await seed();
      await admin();
      const { importDemo } = await import("./scripts/simulated-readings.js");
      await importDemo();
      await importDemo();
      assert.equal(
        (await query("SELECT COUNT(*) n FROM bin_readings"))[0].n,
        3600,
      );
      const token = (
        await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        })
      ).body.data.accessToken;
      const rows = (await get("overflow?source=SIMULATED", token).expect(200))
        .body.data;
      assert.equal(rows.length, 10);
      const first = rows[0].id;
      const batch = (
        await send("overflow/batch", { source: "SIMULATED" }, token).expect(200)
      ).body.data;
      assert.equal(batch.length, 10);
      assert.equal(
        (
          await query(
            "SELECT COUNT(*) n FROM bin_predictions WHERE data_source='SIMULATED' AND training_source='SIMULATED'",
          )
        )[0].n,
        20,
      );
      const latest = (await get("overflow?source=SIMULATED", token).expect(200))
        .body.data;
      assert.deepEqual(
        latest[0].predictions.map((p) => Number(p.fill)),
        batch[0].predictions.map((p) => p.fill),
      );
      const urgent = (
        await get("overflow?source=SIMULATED&urgent=true", token).expect(200)
      ).body.data;
      assert.equal(
        urgent.length,
        latest.filter((b) => ["HIGH", "CRITICAL"].includes(b.risk)).length,
      );
      const path = "overflow/" + first;
      assert.equal(
        (await send(path + "/forecast", {}, token).expect(200)).body.data[0]
          .status,
        "INSUFFICIENT_HISTORY",
      );
      for (const hours of [12, 6, 0]) {
        await send(
          path + "/readings",
          {
            area: "MARKET",
            fill: 60 - hours,
            recordedAt: new Date(
              Date.now() - hours * 3600000 - 2000,
            ).toISOString(),
          },
          token,
        ).expect(201);
      }
      const manual = (await send(path + "/forecast", {}, token).expect(200))
        .body.data[0];
      assert.equal(manual.source, "MANUAL");
      assert.equal(manual.predictions.length, 2);
      assert.equal(
        (await get(path + "/history", token).expect(200)).body.data.readings
          .length,
        3,
      );
      assert.equal(
        (await get(path + "/history?source=SIMULATED", token).expect(200)).body
          .data.readings.length,
        360,
      );
      await send(
        path + "/readings",
        { area: "MARKET", fill: 70 },
        token,
      ).expect(201);
      assert.equal(
        (await get("overflow", token)).body.data[0].predictions.length,
        0,
      );
      assert.equal(
        (await query("SELECT COUNT(*) n FROM bin_predictions"))[0].n,
        22,
      );
      return;
    }
    if (live) {
      await migrate();
      await seed();
      await admin();
      await send("auth/register", person).expect(201);
      const citizenToken = (await login(person)).body.data.accessToken;
      const adminToken = (
        await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        })
      ).body.data.accessToken;
      const [ward] = await query("SELECT id FROM wards LIMIT 1");
      const sharp = (await import("sharp")).default;
      const image = sharp("../ai-service/garbage.png");
      for (const [latitude, photo] of [
        [17, await image.clone().png().toBuffer()],
        [17.0004, await image.clone().resize(480).png().toBuffer()],
      ]) {
        const response = await api
          .post("/api/complaints")
          .auth(citizenToken, { type: "bearer" })
          .field({
            title: "Synthetic integration report",
            description: "Local test",
            address: "Test address",
            latitude,
            longitude: 78,
            wardId: ward.id,
            locationType: "STREET",
          })
          .attach("images", photo, "test.png")
          .expect(201);
        assert.equal(response.body.data.duplicateCheck, "COMPLETED");
      }
      const persisted = await query(
        "SELECT detected_class label,waste_category category,confidence,bounding_box box FROM ai_detections",
      );
      assert.ok(persisted.some((d) => d.label === "bottle"));
      for (const d of persisted) {
        assert.equal(d.category, null);
        assert.ok(+d.confidence > 0 && +d.confidence <= 1);
        assert.ok(d.box.x2 > d.box.x1 && d.box.y2 > d.box.y1);
      }
      console.log("Live stored detections", persisted.length);
      const list = (await get("admin/duplicates", adminToken).expect(200)).body
        .data.items;
      assert.equal(list.length, 1);
      assert.ok(list[0].hashDistance <= 8);
      await patch(
        "admin/duplicates/" + list[0].id + "/confirm",
        {},
        adminToken,
      ).expect(200);
      return;
    }
    if (process.env.TEST_BROWSER === "1") {
      await migrate();
      await seed();
      await admin();
      const { browserChecks } = await import("./scripts/browser-checks.js");
      if (overflowLive) {
        await query(
          "INSERT INTO waste_bins(bin_code,ward_id,name,latitude,longitude,capacity_kg,waste_type,status) SELECT 'TEST-ONLY',id,'Disposable test',17,78,100,'DRY','ACTIVE' FROM wards WHERE ward_code='DEMO-1'",
        );
        await (await import("./scripts/simulated-readings.js")).importDemo();
      }
      return browserChecks(app, env, person);
    }
    await t.test("repeat migrations and seeds, enforce checks", async () => {
      await migrate();
      await migrate();
      await seed();
      const original = await query(
        "SELECT id,latitude,longitude FROM waste_bins ORDER BY id",
      );
      await query(
        "UPDATE waste_bins SET latitude=17.421,longitude=78.472 WHERE bin_code='DEMO-4-1'",
      );
      await seed();
      assert.deepEqual(
        await query("SELECT id,latitude,longitude FROM waste_bins ORDER BY id"),
        original,
      );
      assert.equal(Number(original[6].latitude), 17.4137664);
      await query("UPDATE waste_bins SET is_demo=0,latitude=16 WHERE id=?", [
        original[0].id,
      ]);
      await seed();
      assert.equal(
        Number(
          (
            await query("SELECT latitude FROM waste_bins WHERE id=?", [
              original[0].id,
            ])
          )[0].latitude,
        ),
        16,
      );
      await query("UPDATE waste_bins SET is_demo=1 WHERE id=?", [
        original[0].id,
      ]);
      await seed();
      for (const [table, n] of Object.entries({
        wards: 5,
        waste_bins: 10,
        vehicles: 3,
        bin_readings: 0,
        bin_predictions: 0,
        schema_migrations: 10,
      }))
        assert.equal((await query("SELECT COUNT(*) n FROM " + table))[0].n, n);
      for (const sql of [
        "UPDATE wards SET latitude=91",
        "UPDATE waste_bins SET current_fill_level=-1",
        "UPDATE vehicles SET capacity_kg=0",
      ])
        await assert.rejects(query(sql), {
          code: "ER_CHECK_CONSTRAINT_VIOLATED",
        });
      await admin();
      await assert.rejects(admin(), { code: "ER_DUP_ENTRY" });
    });
    await t.test("registration, validation, duplicate and origin", async () => {
      await api
        .post("/api/auth/register")
        .set("Origin", "https://other.example")
        .send(person)
        .expect(403);
      for (const changes of [
        { password: "bad" },
        { role: "ADMIN" },
        { email: "bad" },
      ])
        await send("auth/register", { ...person, ...changes }).expect(400);
      const r = await send("auth/register", person).expect(201);
      assert.equal(r.body.data.user.role, "CITIZEN");
      await send("auth/register", {
        ...person,
        email: person.email.toLowerCase(),
      }).expect(409);
    });
    await t.test("login, JWT and permissions", async () => {
      await send("auth/login", {
        email: person.email,
        password: "wrong",
      }).expect(401);
      citizen = await login(person);
      assert.match(
        citizen.headers["set-cookie"][0],
        /HttpOnly.*SameSite=Strict/,
      );
      const token = citizen.body.data.accessToken;
      await get("auth/me", token).expect(200);
      await api
        .post("/api/auth/refresh")
        .set("Origin", "https://example.invalid")
        .set("Cookie", cookie(citizen))
        .expect(403);
      const { original, photo } = await import("./src/middleware/photos.js");
      await assert.rejects(original("../.env"));
      await assert.rejects(
        photo({}, { storage_path: "complaints/../../.env" }),
        { status: 404 },
      );
      await get("auth/me").expect(401);
      for (const options of [{ expiresIn: -1 }, { algorithm: "HS384" }])
        await get(
          "auth/me",
          jwt.sign(
            { sub: String(citizen.body.data.user.id) },
            env.JWT_ACCESS_SECRET,
            options,
          ),
        ).expect(401);
      await get("auth/me", token + "bad").expect(401);
      await get("admin/users", token).expect(403);
      await get("admin/dashboard/summary", token).expect(403);
      await get("admin/vehicles", token).expect(403);
      await get("worker/assignment", token).expect(403);
      assert.equal((await get("bins", token).expect(200)).body.data.length, 0);
      await patch("auth/profile", { role: "ADMIN" }, token).expect(400);
      await patch("auth/profile", { phone: "+919876543210" }, token).expect(
        200,
      );
    });
    await t.test(
      "one refresh winner, logout and password revocation",
      async () => {
        const results = await Promise.all([
          refresh(cookie(citizen)),
          refresh(cookie(citizen)),
        ]);
        assert.deepEqual(results.map((x) => x.status).sort(), [200, 401]);
        const fresh = cookie(results.find((r) => r.status === 200));
        await send("auth/logout", {}, null, fresh).expect(204);
        await refresh(fresh).expect(401);
        const session = await login(person);
        await patch(
          "auth/change-password",
          { currentPassword: person.password, newPassword: "Az2" + random() },
          session.body.data.accessToken,
        ).expect(204);
        await refresh(cookie(session)).expect(401);
      },
    );
    await t.test("admin worker transaction, lists and status", async () => {
      manager = (
        await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        })
      ).body.data;
      const token = manager.accessToken;
      const wardId = (await get("wards", token).expect(200)).body.data[0].id;
      const input = {
        ...person,
        email: "worker@example.org",
        employeeCode: "E1",
        wardId,
      };
      worker = (await send("admin/workers", input, token).expect(201)).body
        .data;
      await send(
        "admin/workers",
        { ...input, email: "rollback@example.org" },
        token,
      ).expect(409);
      assert.equal(
        (
          await get(
            "admin/users?role=WORKER&search=example&isActive=true",
            token,
          ).expect(200)
        ).body.data.length,
        1,
      );
      await get("admin/workers", token).expect(200);
      assert.equal(
        (await get("admin/dashboard/summary", token).expect(200)).body.data
          .activeWorkers,
        1,
      );
      assert.equal(
        (await get("admin/vehicles", token).expect(200)).body.data.length,
        3,
      );
      const staff = await login(input);
      assert.equal(
        (
          await get("worker/assignment", staff.body.data.accessToken).expect(
            200,
          )
        ).body.data.employeeCode,
        input.employeeCode,
      );
      await get("admin/users/" + worker.id, token).expect(200);
      const session = await login(input);
      const disable = (id) =>
        patch("admin/users/" + id + "/status", { isActive: false }, token);
      await disable(manager.user.id).expect(409);
      await disable(worker.id).expect(200);
      await get("auth/me", session.body.data.accessToken).expect(401);
      await send("auth/login", {
        email: input.email,
        password: input.password,
      }).expect(401);
      await patch(
        "admin/users/" + worker.id + "/status",
        { isActive: true },
        token,
      ).expect(200);
      await refresh(cookie(session)).expect(401);
      assert.equal((await query("SELECT * FROM audit_logs")).length, 4);
    });
    const { checks } = await import("./scripts/collection-checks.js");
    await checks({
      t,
      api,
      query,
      env,
      manager,
      citizen,
      person,
      login,
      get,
      send,
      patch,
    });
    await t.test(
      "task target, self-match and expired session constraints",
      async () => {
        const [profile] = await query(
          "SELECT id,ward_id FROM worker_profiles WHERE user_id=?",
          [worker.id],
        );
        const [bin] = await query("SELECT id FROM waste_bins LIMIT 1");
        const report = await query(
          "INSERT INTO complaints(complaint_number,citizen_id,ward_id,title,description,latitude,longitude,address,location_type,status) VALUES('T1',?,?,'Test','Test',0,0,'Test','OTHER','OPEN')",
          [citizen.body.data.user.id, profile.ward_id],
        );
        const check = { code: "ER_CHECK_CONSTRAINT_VIOLATED" };
        await assert.rejects(
          query(
            "INSERT INTO duplicate_matches(complaint_id,matched_complaint_id,image_hash_distance,geographical_distance_m,time_difference_minutes,similarity_score,verification_status) VALUES(?,?,0,0,0,0,'PENDING')",
            [report.insertId, report.insertId],
          ),
          check,
        );
        for (const pair of [
          [null, null],
          [report.insertId, bin.id],
        ])
          await assert.rejects(
            query(
              "INSERT INTO collection_tasks(task_number,worker_id,assigned_by,complaint_id,bin_id,priority_level,status,scheduled_at) VALUES('T1',?,?,?,?,'LOW','OPEN',UTC_TIMESTAMP())",
              [profile.id, manager.user.id, ...pair],
            ),
            check,
          );
        const session = await login({
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD,
        });
        await query(
          "UPDATE refresh_tokens SET expires_at=UTC_TIMESTAMP() WHERE user_id=?",
          [manager.user.id],
        );
        await refresh(cookie(session)).expect(401);
      },
    );
  },
);
