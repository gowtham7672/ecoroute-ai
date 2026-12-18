import assert from "node:assert/strict";
export async function fixtures(query, citizen) {
  const [{ id: wardId }] = await query("SELECT id FROM wards LIMIT 1");
  const ids = [];
  for (const [i, days] of [1, 2, 10, 3, 2, 1, 95].entries()) {
    const row = await query(
      `INSERT INTO complaints(complaint_number,citizen_id,ward_id,title,description,latitude,longitude,address,location_type,status,created_at,duplicate_of_id)
 VALUES(?,?,?,'Simulated report','Test only',?,78,'Simulated','OTHER',?,DATE_SUB(NOW(),INTERVAL ? DAY),?)`,
      [
        "SIM-" + i,
        citizen,
        wardId,
        i === 3 ? 18 : 17 + i * 0.0002,
        i === 2 ? "RESOLVED" : i === 4 ? "REJECTED" : "OPEN",
        days,
        i === 5 ? ids[0] : null,
      ],
    );
    ids.push(row.insertId);
  }
  const bin = await query(
    `INSERT INTO waste_bins(bin_code,ward_id,name,latitude,longitude,capacity_kg,current_fill_level,waste_type,status) VALUES('SIM',?,'Simulated',17,78,100,10,'MIXED','ACTIVE')`,
    [wardId],
  );
  return { id: ids[0], wardId, bin: bin.insertId };
}
export async function checks({
  query,
  ids: { id, wardId, bin },
  a,
  c,
  send,
  get,
  patch,
}) {
  const h = "admin/hotspots",
    p = "admin/priorities",
    item = p + "/" + id;
  await get(h + "/latest").expect(401);
  await send(h + "/analyze", {}, c).expect(403);
  await get(p, c).expect(403);
  await send(h + "/analyze", { days: 91 }, a).expect(400);
  assert.equal((await get(h + "/latest", a)).body.data.run, null);
  const run = (await send(h + "/analyze", { wardId, days: 30 }, a).expect(200))
    .body.data;
  assert.equal(run.run.analyzed, 4);
  assert.equal(run.run.noise, 1);
  const [group] = run.clusters;
  assert.equal(group.active, 2);
  assert.equal(group.resolved, 1);
  assert.equal(group.recurring, true);
  assert.equal(
    (await get(h + "/" + group.id + "/complaints", a).expect(200)).body.data
      .length,
    3,
  );
  assert.equal(
    (await get(h + "/latest?risk=CRITICAL", a)).body.data.clusters.length,
    0,
  );
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(
    (await send(h + "/analyze", { from: today, to: today }, a).expect(200)).body
      .data.clusters.length,
    0,
  );
  await send(item + "/calculate", { kg: 20 }, a).expect(400);
  await send(
    item + "/calculate",
    { kg: 20, note: "Simulated scale estimate", category: "SCHOOL" },
    a,
  ).expect(200);
  const row = async () =>
    (await get(p, a).expect(200)).body.data.rows.find((r) => r.id === id);
  assert.deepEqual((await row()).breakdown.missing, ["overflow"]);
  await patch(item + "/override", { level: "CRITICAL", reason: " " }, a).expect(
    400,
  );
  await patch(
    item + "/override",
    { level: "CRITICAL", reason: "Test" },
    c,
  ).expect(403);
  await patch(
    item + "/override",
    { level: "CRITICAL", reason: "Test" },
    a,
  ).expect(200);
  const path = "overflow/" + bin;
  for (const hours of [12, 6, 0])
    await send(
      path + "/readings",
      {
        area: "MARKET",
        fill: 60 - hours,
        recordedAt: new Date(Date.now() - hours * 3600000 - 2000).toISOString(),
      },
      a,
    ).expect(201);
  const forecast = (await send(path + "/forecast", {}, a).expect(200)).body
    .data[0];
  await send(p + "/recalculate", {}, a).expect(200);
  const r = await row();
  assert.equal(r.priority, "CRITICAL");
  assert.equal(
    r.breakdown.factors.overflow,
    Math.max(...forecast.predictions.map((o) => o.fill)),
  );
  assert.equal(r.breakdown.incomplete, false);
  assert.equal(r.breakdown.count, 2);
  assert.ok(
    (await get(p + "?high=true", a)).body.data.rows.some((r) => r.id === id),
  );
  await patch(
    item + "/override",
    { level: null, reason: "Test restore" },
    a,
  ).expect(200);
  assert.equal((await row()).priority, r.breakdown.level);
  assert.equal(
    (
      await query(
        "SELECT COUNT(*) n FROM audit_logs WHERE action IN ('OVERRIDE_PRIORITY','RESTORE_PRIORITY')",
      )
    )[0].n,
    2,
  );
  await query("UPDATE waste_bins SET is_demo=1 WHERE id=?", [bin]);
  await send(item + "/calculate", {}, a).expect(200);
  assert.equal((await row()).breakdown.binId, null);
  assert.equal(
    (await query("SELECT COUNT(*) n FROM priority_overrides"))[0].n,
    2,
  );
}
