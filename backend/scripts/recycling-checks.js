import assert from "node:assert/strict";
import sharp from "sharp";
export async function recyclingChecks({
  t,
  query,
  send,
  get,
  patch,
  api,
  login,
  person,
  citizen,
  a,
  env,
  app,
}) {
  const c = citizen.accessToken;
  const [ward, otherWard] = (await get("wards", c)).body.data;
  const stranger = { ...person, email: "stranger@example.org" };
  await send("auth/register", stranger).expect(201);
  const unrelated = (await login(stranger)).body.data.accessToken;
  const workers = [];
  for (const key of [1, 2, 3]) {
    const worker = {
      ...person,
      fullName: "Test Worker " + key,
      email: "pickup" + key + "@example.org",
      employeeCode: "P" + key,
      wardId: key === 3 ? otherWard.id : ward.id,
    };
    await send("admin/workers", worker, a).expect(201);
    workers.push((await login(worker)).body.data.accessToken);
  }
  if (process.env.TEST_BROWSER === "1")
    return (await import("./browser-checks.js")).browserChecks(
      app,
      env,
      person,
    );
  const [w, other] = workers;
  const [first, , third] = await query(
    "SELECT id FROM worker_profiles ORDER BY id",
  );
  const root = "recycling";
  const png = await sharp({
    create: { width: 40, height: 40, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const form = {
    title: "Simulated boxes",
    description: "Test only",
    material: "CARDBOARD",
    estimatedKg: 12.5,
    wardId: ward.id,
    address: "Test address",
    latitude: 17,
    longitude: 78,
    preferredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  };
  const create = (changes = {}, image = png) =>
    api
      .post("/api/recycling")
      .auth(c, { type: "bearer" })
      .field({ ...form, ...changes })
      .attach("images", image, "test.png");
  const make = async (changes) =>
    root + "/" + (await create(changes).expect(201)).body.data.id;
  const schedule = {
    workerId: first.id,
    scheduledAt: new Date(Date.now() + 3600000).toISOString(),
  };
  const stats = async (token) =>
    (await get(root + "/stats", token).expect(200)).body.data;
  let path;
  await t.test(
    "recycling rejects invalid categories, dates, coordinates, weights and photos",
    async () => {
      await get(root).expect(401);
      for (const bad of [
        { material: "HAZARD" },
        { estimatedKg: -1 },
        { estimatedKg: 0 },
        { latitude: 111 },
        { preferredDate: "2020-01-01" },
      ])
        await create(bad).expect(400);
      await create({}, Buffer.from("invalid")).expect(400);
      assert.equal((await get(root, c)).body.data.length, 0);
    },
  );
  await t.test(
    "submission during AI outage, private photos and pending edits",
    async () => {
      await get("health/ai").expect(503);
      path = await make();
      const row = (await get(path, c).expect(200)).body.data;
      const photo = path + "/photos/" + row.photos[0].id;
      await get(photo, c).expect("Content-Type", /webp/).expect(200);
      await get(photo, a).expect(200);
      for (const token of [unrelated, w]) {
        await get(path, token).expect(404);
        await get(photo, token).expect(404);
        assert.equal((await get(root, token)).body.data.length, 0);
      }
      await patch(path + "/edit", form, unrelated).expect(404);
      await patch(path + "/edit", { ...form, estimatedKg: 15 }, c).expect(200);
      assert.equal(+(await get(path, a)).body.data.estimatedKg, 15);
      await patch(path + "/approve", { material: form.material }, c).expect(
        403,
      );
      await patch(path + "/assign", schedule, a).expect(409);
      await patch(path + "/approve", { material: "METAL" }, a).expect(409);
      await patch(path + "/approve", { material: form.material }, a).expect(
        200,
      );
      await patch(path + "/withdraw", {}, c).expect(409);
    },
  );
  await t.test(
    "ward, booking, duplicate assignment and worker isolation",
    async () => {
      await patch(
        path + "/assign",
        { ...schedule, workerId: third.id },
        a,
      ).expect(409);
      await patch(path + "/assign", schedule, a).expect(200);
      const [{ id: demoBin }] = await query(
        "SELECT id FROM waste_bins WHERE ward_id=? LIMIT 1",
        [ward.id],
      );
      const { insertId: binId } = await query(
        "INSERT INTO waste_bins(bin_code,ward_id,name,latitude,longitude,capacity_kg,waste_type,status) SELECT 'TEST-ONLY',id,'Disposable test',17,78,100,'DRY','ACTIVE' FROM wards WHERE ward_code='DEMO-1'",
      );
      await send("admin/tasks", { ...schedule, binId }, a).expect(409);
      await send(
        "admin/tasks",
        {
          ...schedule,
          binId: demoBin,
          scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        },
        a,
      ).expect(409);
      assert.deepEqual(
        (await get("bins", c)).body.data.map((r) => r.id),
        [binId],
      );
      await patch(path + "/assign", schedule, a).expect(409);
      const conflict = await make();
      await patch(conflict + "/approve", { material: form.material }, a).expect(
        200,
      );
      await patch(conflict + "/assign", schedule, a).expect(409);
      for (const delta of [-44, 29, 44])
        await patch(
          conflict + "/assign",
          {
            ...schedule,
            scheduledAt: new Date(
              Date.parse(schedule.scheduledAt) + delta * 60000,
            ).toISOString(),
          },
          a,
        ).expect(409);
      const later = {
        ...schedule,
        scheduledAt: new Date(Date.now() + 7200000).toISOString(),
      };
      await send("admin/tasks", { ...later, binId }, a).expect(201);
      await patch(conflict + "/assign", later, a).expect(409);
      await patch(conflict + "/cancel", {}, a).expect(400);
      await patch(
        conflict + "/cancel",
        { reason: "Test cancellation" },
        a,
      ).expect(200);
      await get(path, other).expect(404);
      await patch(path + "/start", {}, other).expect(404);
      await patch(path + "/problem", { reason: "Access blocked" }, w).expect(
        200,
      );
      await patch(path + "/start", {}, w).expect(409);
      await patch(path + "/resolve", { reason: "Access restored" }, a).expect(
        200,
      );
      await patch(path + "/start", {}, w).expect(200);
    },
  );
  await t.test(
    "evidence, actual weight, concurrent completion and scoped statistics",
    async () => {
      const evidence = (token, image) =>
        api
          .post("/api/" + path + "/evidence")
          .auth(token, { type: "bearer" })
          .attach("images", image, "test.png");
      const actual = { actualKg: 10.125, condition: "Dry" };
      await patch(path + "/collect", actual, w).expect(409);
      await evidence(other, png).expect(404);
      await evidence(w, Buffer.from("bad")).expect(400);
      await evidence(w, png).expect(201);
      await patch(path + "/collect", { ...actual, actualKg: 0 }, w).expect(400);
      await patch(path + "/collect", actual, w).expect(200);
      const row = (await get(path, a)).body.data;
      assert.equal(+row.actualKg, 10.125);
      const photo =
        path + "/photos/" + row.photos.find((p) => p.kind === "EVIDENCE").id;
      await get(photo, c).expect(404);
      await get(photo, a).expect(200);
      assert.equal(+(await stats(a)).verifiedKg, 0);
      const finish = { verifiedKg: 10.125, evidenceVerified: true };
      await patch(path + "/complete", { ...finish, verifiedKg: 20 }, a).expect(
        409,
      );
      const responses = await Promise.all(
        [1, 2].map(() => patch(path + "/complete", finish, a)),
      );
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
      await get(path, w).expect(404);
      const data = await stats(c);
      assert.equal(data.completed, 1);
      assert.equal(+data.verifiedKg, 10.125);
      assert.equal(+data.monthly[0].verifiedKg, 10.125);
      assert.equal(+data.categories[0].verifiedKg, 10.125);
      assert.equal(data.completionRate, 50);
      assert.equal((await stats(unrelated)).total, 0);
      assert.equal(
        (
          await get(
            root +
              "?date=" +
              form.preferredDate +
              "&wardId=" +
              ward.id +
              "&status=COMPLETED&material=CARDBOARD&search=boxes",
            a,
          )
        ).body.data.length,
        1,
      );
      assert.equal(
        (await get(path, c)).body.data.history.filter(
          (h) => h.event === "COMPLETE",
        ).length,
        1,
      );
    },
  );
  await t.test(
    "rejection, citizen cancellation and specialist review gates",
    async () => {
      const reject = await make();
      await patch(reject + "/reject", { reason: " " }, a).expect(400);
      await patch(reject + "/reject", { reason: "Wrong category" }, a).expect(
        200,
      );
      assert.equal((await get(reject, c)).body.data.reason, "Wrong category");
      const withdraw = await make();
      await patch(withdraw + "/withdraw", {}, c).expect(200);
      await patch(withdraw + "/edit", form, c).expect(409);
      const special = await make({ material: "E_WASTE" });
      await patch(special + "/approve", { material: "E_WASTE" }, a).expect(409);
      await patch(
        special + "/approve",
        { material: "E_WASTE", specialistConfirmed: true },
        a,
      ).expect(200);
      await patch(special + "/assign", schedule, a).expect(409);
    },
  );
  await t.test(
    "simultaneous pickup slots serialize and exact boundaries are free",
    async () => {
      const paths = [await make(), await make()];
      await get(root + "?page=0", c).expect(400);
      const page1 = (await get(root + "?page=1&limit=1", c).expect(200)).body
        .data;
      const page2 = (await get(root + "?page=2&limit=1", c).expect(200)).body
        .data;
      assert.equal(page1.length, 1);
      assert.notEqual(page1[0].id, page2[0].id);
      for (const p of paths)
        await patch(p + "/approve", { material: form.material }, a).expect(200);
      const time = Date.now() + 6 * 3600000;
      const book = (path, minutes) =>
        patch(
          path + "/assign",
          {
            ...schedule,
            scheduledAt: new Date(time + minutes * 60000).toISOString(),
          },
          a,
        );
      const results = await Promise.all(paths.map((p, i) => book(p, i * 10)));
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const won = results.findIndex((r) => r.status === 200);
      await book(paths[1 - won], won * 10 + 45).expect(200);
    },
  );
}
