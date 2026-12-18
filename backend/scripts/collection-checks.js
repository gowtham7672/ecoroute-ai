import { pool } from "../src/repositories/database.js";
import assert from "node:assert/strict";
import sharp from "sharp";
import { readdir } from "node:fs/promises";
export async function checks({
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
}) {
  const a = manager.accessToken,
    c = citizen.body.data.accessToken;
  const [profile] = await query(
    "SELECT id,ward_id wardId FROM worker_profiles",
  );
  const wardId = profile.wardId;
  const w = (await login({ ...person, email: "worker@example.org" })).body.data
    .accessToken;
  const other = { ...person, email: "else@example.org" };
  await send("auth/register", other).expect(201);
  const stranger = (await login(other)).body.data.accessToken;
  const second = {
    ...person,
    email: "another@example.org",
    wardId,
    employeeCode: "WK2",
  };
  await send("admin/workers", second, a).expect(201);
  const outsider = (await login(second)).body.data.accessToken;
  const png = await sharp({
    create: { width: 40, height: 30, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const report = (fields = {}, file = png) => {
    const r = api
      .post("/api/complaints")
      .auth(c, { type: "bearer" })
      .field({
        wardId,
        title: "Collection needed",
        description: "Roadside pile",
        address: "Test location",
        latitude: 17,
        longitude: 78,
        locationType: "STREET",
        ...fields,
      });
    return file ? r.attach("images", file, "photo.png") : r;
  };
  const files = () =>
    readdir(env.UPLOAD_DIR, { recursive: true }).then((r) =>
      r.filter((p) => p.endsWith(".webp")).sort(),
    );
  let key, img, task, binId;
  await t.test(
    "invalid uploads, location, ward, ownership fields and cleanup",
    async () => {
      await report({}, null).expect(400);
      await report()
        .attach("images", png.subarray(0, 12), "broken.png")
        .expect(400);
      await report({}, Buffer.from("executable")).expect(400);
      await report({}, Buffer.alloc(5242881)).expect(400);
      await report({ latitude: 91 }).expect(400);
      await report({ citizenId: 1 }).expect(400);
      await report({ wardId: 99999 }).expect(400);
      await report()
        .attach("images", png, "2.png")
        .attach("images", png, "3.png")
        .attach("images", png, "4.png")
        .expect(400);
      assert.deepEqual(await files(), []);
    },
  );
  await t.test(
    "history failure rolls back report, metadata and disk writes",
    async () => {
      await pool.query(
        "CREATE TRIGGER reject_history BEFORE INSERT ON complaint_status_history FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test'",
      );
      try {
        await report().expect(500);
      } finally {
        await pool.query("DROP TRIGGER reject_history");
      }
      assert.equal((await query("SELECT * FROM complaints")).length, 0);
      assert.deepEqual(await files(), []);
    },
  );
  await t.test("report access and review", async () => {
    const row = (
      await report()
        .attach("images", await sharp(png).jpeg().toBuffer(), "test.jpg")
        .attach("images", await sharp(png).webp().toBuffer(), "test.webp")
        .expect(201)
    ).body.data;
    assert.equal(row.images.length, 3);
    key = row.id;
    await send("admin/hotspots/analyze", {}, a).expect(503);
    await send("admin/priorities/" + key + "/calculate", {}, a).expect(200);
    const analysis = "complaints/" + key + "/ai-analysis",
      image = row.images[0].id;
    const retry = "admin/ai/reprocess/" + image,
      annotated = analysis + "/images/" + image + "/annotated";
    assert.equal(row.images[0].aiStatus, "FAILED");
    await get(analysis, stranger).expect(404);
    await get(analysis, w).expect(404);
    await send(retry, {}, c).expect(403);
    t.vision.enabled = true;
    for (let i = 0; i < 2; i++) {
      const result = (await send(retry, {}, a).expect(200)).body.data;
      assert.equal(result.status, "COMPLETED");
      assert.equal(result.detections.length, 3);
    }
    t.vision.enabled = false;
    await get(annotated, stranger).expect(404);
    await get(annotated, c).expect("Content-Type", /webp/).expect(200);
    const stored = (await get(analysis, c).expect(200)).body.data[0];
    assert.equal(stored.detections[1].box.x1, 10);
    const insights = (await get("admin/ai/detections?limit=1", a).expect(200))
      .body.data;
    assert.equal(insights.totals.awaiting, 1);
    assert.equal(insights.objects[0].count, 3);
    await patch(
      "admin/ai/review/" + image,
      {
        decision: "CORRECTED",
        note: "Test correction",
        attempt: stored.attempt,
      },
      a,
    ).expect(200);
    img = "complaints/" + key + "/images/" + row.images[0].id;
    assert.equal(row.status, "OPEN");
    await get(img).expect(401);
    await get(img, c).expect("Content-Type", /webp/).expect(200);
    for (const path of [
      img,
      "complaints/" + key,
      "complaints/" + key + "/history",
    ])
      await get(path, stranger).expect(404);
    await get(img, w).expect(404);
    await get("complaints/my?search=needed&status=OPEN", c).expect(200);
    await patch("admin/complaints/" + key + "/verify", {}, c).expect(403);
    await patch("admin/complaints/" + key + "/verify", {}, a).expect(200);
    await patch("admin/complaints/" + key + "/verify", {}, a).expect(409);
    const depot = (
      await send(
        "admin/routes/depots",
        {
          name: "Synthetic",
          address: "Test",
          latitude: 17,
          longitude: 78,
          active: true,
          demo: true,
        },
        a,
      ).expect(201)
    ).body.data.id;
    const sample = (await get("admin/routes?demo=true", a).expect(200)).body
      .data;
    await send(
      "admin/routes/optimize",
      {
        startId: depot,
        endId: depot,
        demo: true,
        vehicles: [sample.vehicles[0].id],
        stops: [{ key: sample.candidates[0].code, kg: 10, note: "Test" }],
      },
      a,
    ).expect(503);
    await patch(
      "admin/complaints/" + key + "/priority",
      { priority: "HIGH", reason: "Synthetic urgency test" },
      a,
    ).expect(200);
    const reject = (await report().expect(201)).body.data.id;
    await patch("admin/complaints/" + reject + "/reject", {}, a).expect(400);
    await patch(
      "admin/complaints/" + reject + "/reject",
      { reason: "Outside service area" },
      a,
    ).expect(200);
    assert.equal(
      (await get("complaints/" + reject, c)).body.data.rejectionReason,
      "Outside service area",
    );
  });
  const assign = (target) =>
    send(
      "admin/tasks",
      {
        ...target,
        workerId: profile.id,
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
      },
      a,
    );
  await t.test(
    "demo bins stay outside worker dispatch and manual readings",
    async () => {
      const [sample] = await query(
        "SELECT id FROM waste_bins WHERE ward_id=? AND is_demo=1 LIMIT 1",
        [wardId],
      );
      await assign({ binId: sample.id }).expect(409);
      const visible = (await get("overflow", w).expect(200)).body.data;
      assert.ok(visible.every((row) => !row.demo));
      await send(
        "overflow/" + sample.id + "/readings",
        { fill: 12, area: "OTHER" },
        w,
      ).expect(403);
    },
  );
  await t.test(
    "worker eligibility, bin updates, concurrent assignment",
    async () => {
      await get("admin/eligible-workers?wardId=" + wardId, a).expect(200);
      binId = (
        await send(
          "admin/bins",
          {
            wardId,
            name: "Test",
            code: "TEST",
            latitude: 0,
            longitude: 0,
            capacity: 50,
            type: "DRY",
            status: "ACTIVE",
          },
          a,
        ).expect(201)
      ).body.data.id;
      await patch(
        "admin/bins/" + binId + "/status",
        { status: "MAINTENANCE" },
        a,
      ).expect(200);
      assert.deepEqual((await get("bins", c).expect(200)).body.data, []);
      await patch("admin/bins/" + binId, { fill: 101 }, a).expect(400);
      await patch("admin/bins/" + binId, { fill: 85 }, a).expect(200);
      await patch(
        "admin/bins/" + binId + "/status",
        { status: "ACTIVE" },
        a,
      ).expect(200);
      await assign({ binId, complaintId: key }).expect(400);
      const [otherWard] = await query(
        "SELECT id FROM waste_bins WHERE ward_id<>? LIMIT 1",
        [wardId],
      );
      await assign({ binId: otherWard.id }).expect(409);
      await query(
        "UPDATE worker_profiles SET availability_status='OFFLINE' WHERE id=?",
        [profile.id],
      );
      try {
        await assign({ binId }).expect(409);
      } finally {
        await query(
          "UPDATE worker_profiles SET availability_status='AVAILABLE' WHERE id=?",
          [profile.id],
        );
      }
      for (const target of [{ binId }, { complaintId: key }]) {
        const results = await Promise.all([assign(target), assign(target)]);
        assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
        task = results.find((r) => r.status === 201).body.data.id;
      }
      await get("admin/tasks", a).expect(200);
      await get("worker/tasks", w).expect(200);
      await get(img, w).expect(200);
      await get(img, outsider).expect(404);
    },
  );
  await t.test(
    "task access, evidence ordering, completion, resolution and summaries",
    async () => {
      const path = "worker/tasks/" + task;
      const evidence = (type) =>
        api
          .post("/api/" + path + "/evidence")
          .auth(w, { type: "bearer" })
          .field("evidenceType", type)
          .attach("image", png, "test.png");
      const complete = () =>
        patch(
          path + "/complete",
          { collectedWasteKg: 12.75, notes: "internal" },
          w,
        );
      await get(path, outsider).expect(404);
      await patch(path + "/start", {}, outsider).expect(404);
      await complete().expect(409);
      await patch(path + "/start", {}, w).expect(200);
      await patch(path + "/start", {}, w).expect(409);
      await complete().expect(409);
      const before = await files();
      await evidence("AFTER").expect(409);
      assert.deepEqual(await files(), before);
      const proof =
        "tasks/" +
        task +
        "/evidence/" +
        (await evidence("BEFORE").expect(201)).body.data.beforeId;
      await get(proof, c).expect(404);
      await evidence("AFTER").expect(201);
      await complete().expect(200);
      await complete().expect(409);
      await get(proof, c).expect(200);
      await get(proof, stranger).expect(404);
      await get(proof, outsider).expect(404);
      assert.equal((await get(path + "/history", w)).body.data.length, 3);
      const row = (await get("complaints/" + key, c)).body.data;
      assert.equal(row.status, "RESOLVED");
      assert.equal(row.history.length, 5);
      assert.ok(!JSON.stringify(row).includes("internal"));
      for (const [token, k, v] of [
        [c, "resolved", 1],
        [w, "kilograms", 12.75],
        [a, "activeTasks", 1],
      ])
        assert.equal(
          Number(
            (await get("operations/summary", token).expect(200)).body.data[k],
          ),
          v,
        );
    },
  );
  await t.test(
    "bin collection releases the target and records the manual reset",
    async () => {
      const row = (await get("admin/tasks?status=ASSIGNED", a).expect(200)).body
        .data[0];
      const path = "worker/tasks/" + row.id;
      assert.equal(row.binId, binId);
      await patch("admin/bins/" + binId, { fill: 10 }, a).expect(409);
      await patch(path + "/start", {}, w).expect(200);
      for (const stage of ["BEFORE", "AFTER"]) {
        await api
          .post("/api/" + path + "/evidence")
          .auth(w, { type: "bearer" })
          .field("evidenceType", stage)
          .attach("image", png, "proof.png")
          .expect(201);
      }
      await patch(path + "/complete", { collectedWasteKg: 0 }, w).expect(400);
      await patch(path + "/complete", { collectedWasteKg: 5 }, w).expect(200);
      const bin = (await get("bins", c)).body.data.find((b) => b.id === binId);
      assert.equal(bin.fillSource, "COLLECTION");
      assert.ok(bin.lastCollectedAt);
      assert.equal(Number(bin.fill), 0);
      await assign({ binId }).expect(201);
    },
  );

  await t.test(
    "duplicate failure, retry, pairs, access and review",
    async () => {
      const base = "admin/duplicates";
      await api.get("/api/" + base).expect(401);
      await get(base, c).expect(403);
      await get(base + "?status=INVALID", a).expect(400);
      const first = (await report({ latitude: 12 }).expect(201)).body.data;
      assert.equal(first.duplicateCheck, "FAILED");
      await send(base + "/retry/" + first.id, {}, a).expect(424);
      t.vision.hashEnabled = true;
      await send(base + "/retry/" + first.id, {}, a).expect(200);
      t.vision.hashes = ["ffffffffffffffff", "0123456789abcdef"];
      const second = (
        await report({ latitude: 12.0004 })
          .attach("images", png, "extra.png")
          .expect(201)
      ).body.data;
      assert.equal(second.duplicateStatus, "PENDING");
      await send(base + "/retry/" + second.id, {}, a).expect(200);
      const list = async (status) =>
        (await get(base + "?status=" + status, a).expect(200)).body.data.items;
      const pending = await list("PENDING");
      assert.equal(pending.length, 1);
      const pair = pending[0];
      assert.equal(pair.hashDistance, 0);
      assert.ok(pair.metres > 44 && pair.metres < 45);
      const [matched] = await query(
        "SELECT id FROM complaint_images WHERE complaint_id=? AND perceptual_hash=?",
        [second.id, "0123456789abcdef"],
      );
      assert.equal(pair.secondImage, matched.id);
      const path = base + "/" + pair.id;
      await get(path, a).expect(200);
      await patch(path + "/confirm", {}, c).expect(403);
      await patch(path + "/confirm", { invalid: true }, a).expect(400);
      await patch("admin/complaints/" + second.id + "/verify", {}, a).expect(
        200,
      );
      await patch(path + "/confirm", {}, a).expect(200);
      await patch(path + "/dismiss", {}, a).expect(409);
      await assign({ complaintId: second.id }).expect(409);
      const tracked = (await get("complaints/" + second.id, c).expect(200)).body
        .data;
      assert.equal(tracked.linkedStatus, "OPEN");
      assert.equal(tracked.history.length, 2);
      assert.equal((await list("CONFIRMED")).length, 1);
      await report({ latitude: 12.1 }).expect(201);
      await report({ latitude: 12.0002 }).expect(201);
      const more = await list("PENDING");
      assert.equal(more.length, 1);
      await patch(base + "/" + more[0].id + "/dismiss", {}, a).expect(200);
      await send(base + "/retry/" + first.id, {}, a).expect(200);
      assert.equal((await list("DISMISSED")).length, 1);
      assert.equal((await list("PENDING")).length, 0);
      await patch("admin/complaints/" + first.id + "/verify", {}, a).expect(
        200,
      );
      const primaryTask = (await assign({ complaintId: first.id }).expect(201))
        .body.data.id;
      const route = "worker/tasks/" + primaryTask;
      await patch(route + "/start", {}, w).expect(200);
      for (const stage of ["BEFORE", "AFTER"])
        await api
          .post("/api/" + route + "/evidence")
          .auth(w, { type: "bearer" })
          .field("evidenceType", stage)
          .attach("image", png, "test.png")
          .expect(201);
      await patch(route + "/complete", { collectedWasteKg: 1 }, w).expect(200);
      const linked = (await get("complaints/" + second.id, c).expect(200)).body
        .data;
      assert.equal(linked.status, "RESOLVED");
      assert.equal(linked.taskId, null);
      assert.deepEqual(
        linked.history.slice(-3).map((h) => h.status),
        ["ASSIGNED", "IN_PROGRESS", "RESOLVED"],
      );
      await query(
        "UPDATE complaints SET created_at=UTC_TIMESTAMP()-INTERVAL 25 HOUR WHERE latitude BETWEEN 12 AND 12.001",
      );
      await report({ latitude: 12 }).expect(201);
      assert.equal((await list("PENDING")).length, 0);
      assert.equal(
        (
          await query(
            "SELECT id FROM audit_logs WHERE action IN ('DUPLICATE_CONFIRMED','DUPLICATE_DISMISSED')",
          )
        ).length,
        2,
      );
    },
  );

  await t.test(
    "overflow permissions, collection snapshots and AI outage",
    async () => {
      const path = "overflow/" + binId;
      await get("overflow").expect(401);
      await get("overflow", c).expect(403);
      await get("overflow?source=SIMULATED", w).expect(403);
      await send("overflow/batch", {}, w).expect(403);
      await send(path + "/readings", { fill: 101, area: "OTHER" }, a).expect(
        400,
      );
      await send(
        path + "/readings",
        { fill: 10, area: "OTHER", source: "SIMULATED" },
        a,
      ).expect(400);
      const bins = (await get("overflow", w).expect(200)).body.data;
      assert.ok(bins.some((r) => r.id === binId));
      const [other] = await query(
        "SELECT id FROM waste_bins WHERE ward_id<>? LIMIT 1",
        [wardId],
      );
      await send(
        "overflow/" + other.id + "/readings",
        { fill: 12, area: "OTHER" },
        w,
      ).expect(403);
      await send(path + "/readings", { fill: 12, area: "PUBLIC" }, w).expect(
        201,
      );
      const history = (await get(path + "/history", a).expect(200)).body.data
        .readings;
      assert.ok(
        history.some((r) => r.collection && r.fill === 0 && r.last === r.at),
      );
      assert.equal(history.at(-1).fill, 12);
      await send(path + "/forecast", {}, a).expect(503);
      await get("overflow/model-info", a).expect(503);
      await get("bins", c).expect(200);
      assert.equal(
        (await query("SELECT count(*) n FROM bin_predictions"))[0].n,
        0,
      );
    },
  );
}
