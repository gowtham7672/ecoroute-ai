import assert from "node:assert/strict";
import sharp from "sharp";
export async function routeChecks({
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
  const root = "admin/routes";
  const { id, wardId, bin } = await (
    await import("./intelligence-checks.js")
  ).fixtures(query, citizen.user.id);
  await query("UPDATE complaints SET status='VERIFIED' WHERE status='OPEN'");
  await query(
    "UPDATE waste_bins SET current_fill_level=90,fill_source='MANUAL' WHERE id=?",
    [bin],
  );
  const workers = [];
  for (const key of [1, 2]) {
    const w = {
      ...person,
      fullName: "Test Worker " + key,
      email: "worker" + key + "@example.org",
      employeeCode: "W" + key,
      wardId,
    };
    await send("admin/workers", w, a).expect(201);
    workers.push((await login(w)).body.data.accessToken);
  }
  const list = async () => (await get(root, a).expect(200)).body.data;
  const workerId = (await list()).workers[0].id;
  const depot = {
    active: true,
    demo: false,
    name: "Test depot",
    latitude: 17.001,
    longitude: 78,
    address: "Test only",
  };
  await send(root + "/depots", { ...depot, latitude: 100 }, a).expect(400);
  const startId = (await send(root + "/depots", depot, a).expect(201)).body.data
    .id;
  const v = {
    name: "Test vehicle",
    type: "Truck",
    capacity: 100,
    workerId,
    registration: "SIM-TRUCK",
    status: "AVAILABLE",
    active: true,
    demo: false,
  };
  await send(root + "/vehicles", { ...v, capacity: 0 }, a).expect(400);
  const vehicle = (await send(root + "/vehicles", v, a).expect(201)).body.data
    .id;
  await send(
    "admin/priorities/" + id + "/calculate",
    { kg: 30, note: "Test estimate" },
    a,
  ).expect(200);
  const data = await list();
  assert.equal(data.vehicles.length, 1);
  assert.deepEqual(
    data.candidates.filter((s) => s.code.startsWith("B")).map((s) => s.code),
    ["B" + bin],
  );
  assert.equal(
    data.candidates.some((s) => s.code === "C" + (id + 5)),
    false,
  );
  assert.ok(
    (await get(root + "?demo=true", a)).body.data.candidates.every(
      (s) => s.code.startsWith("B") && s.code !== "B" + bin,
    ),
  );
  if (process.env.TEST_BROWSER === "1")
    return (await import("./browser-checks.js")).browserChecks(
      app,
      env,
      person,
    );
  const [w, other] = workers;
  await get(root, w).expect(403);
  await get(root).expect(401);
  const body = {
    demo: false,
    startId,
    endId: startId,
    vehicles: [vehicle],
    stops: [{ key: "C" + id }],
  };
  const plan = async () =>
    root +
    "/" +
    (await send(root + "/optimize", body, a).expect(201)).body.data.id;
  await send(
    root + "/optimize",
    { ...body, stops: [{ key: "C" + (id + 1) }] },
    a,
  ).expect(409);
  const path = await plan(),
    conflict = await plan();
  await patch(path + "/assign", {}, a).expect(200);
  await patch(conflict + "/assign", {}, a).expect(409);
  await patch(path + "/cancel", {}, a).expect(200);
  await patch(conflict + "/assign", {}, a).expect(200);
  await patch(conflict + "/publish", {}, a).expect(200);
  assert.ok(!(await list()).candidates.some((s) => s.code === "C" + id));
  const routes = async (token) =>
    (await get("worker/routes", token).expect(200)).body.data;
  assert.equal((await routes(other)).length, 0);
  const r = (await routes(w))[0];
  const task = "worker/tasks/" + r.stops[0].id;
  await patch(task + "/start", {}, w).expect(200);
  assert.equal((await routes(w))[0].status, "IN_PROGRESS");
  await patch(conflict + "/cancel", {}, a).expect(409);
  const png = await sharp({
    create: { width: 40, height: 40, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  for (const stage of ["BEFORE", "AFTER"])
    await api
      .post("/api/" + task + "/evidence")
      .auth(w, { type: "bearer" })
      .field("evidenceType", stage)
      .attach("image", png, "test.png")
      .expect(201);
  await patch(task + "/complete", { collectedWasteKg: 29 }, w).expect(200);
  assert.equal((await routes(w))[0].status, "COMPLETED");
  assert.equal((await get(conflict, a)).body.data.status, "COMPLETED");
  assert.equal((await list()).vehicles[0].available, true);
  const binPath = "overflow/" + bin;
  for (const hours of [12, 6, 0])
    await send(
      binPath + "/readings",
      {
        area: "MARKET",
        fill: 70 - hours,
        recordedAt: new Date(Date.now() - hours * 3600000 - 2000).toISOString(),
      },
      a,
    ).expect(201);
  assert.ok(!(await list()).candidates.some((s) => s.code === "B" + bin));
  const forecast = (await send(binPath + "/forecast", {}, a).expect(200)).body
    .data[0];
  const high = forecast.predictions.some((p) =>
    ["HIGH", "CRITICAL"].includes(p.risk),
  );
  assert.equal(
    (await list()).candidates.some((s) => s.code === "B" + bin),
    high,
  );
  const existing = (
    await send(
      "admin/tasks",
      {
        binId: bin,
        workerId,
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
      },
      a,
    ).expect(201)
  ).body.data;
  body.stops = [{ key: "B" + bin }];
  const stale = await plan();
  await send(
    root + "/vehicles/" + vehicle,
    { ...v, capacity: 95 },
    a,
    null,
    "put",
  ).expect(200);
  await patch(stale + "/assign", {}, a).expect(409);
  const reuse = await plan();
  await patch(reuse + "/assign", {}, a).expect(200);
  await patch(reuse + "/publish", {}, a).expect(200);
  assert.equal((await routes(w))[0].stops[0].id, existing.id);
  await patch(reuse + "/cancel", {}, a).expect(200);
  assert.equal(
    (await get("worker/tasks/" + existing.id, w)).body.data.status,
    "ASSIGNED",
  );
  const demo = (await get(root + "?demo=true", a)).body.data;
  const demoDepot = (
    await send(root + "/depots", { ...depot, demo: true }, a).expect(201)
  ).body.data.id;
  const preview = (
    await send(
      root + "/optimize",
      {
        demo: true,
        startId: demoDepot,
        endId: demoDepot,
        vehicles: [demo.vehicles[0].id],
        stops: [
          { key: demo.candidates[0].code, kg: 10, note: "Synthetic test" },
        ],
      },
      a,
    ).expect(201)
  ).body.data;
  await patch(root + "/" + preview.id + "/assign", {}, a).expect(409);
}
