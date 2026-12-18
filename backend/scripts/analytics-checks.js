import assert from "node:assert/strict";
export async function analyticsChecks({
  t,
  query,
  send,
  get,
  patch,
  login,
  person,
  citizen,
  a,
  env,
  app,
}) {
  const root = "admin/analytics/",
    c = citizen.accessToken;
  const read = async (path = "overview") =>
    (await get(root + path, a).expect(200)).body.data;
  const empty = await read();
  assert.equal(empty.complaints.summary.resolutionPct, null);
  assert.equal(empty.hotspots.summary.identified, null);
  assert.equal(empty.bins.summary.activeBins, 0);
  const insert = async (sql, args = []) =>
    (await query("INSERT INTO " + sql, args)).insertId;
  const ward = await insert(
    "wards(ward_code,name,latitude,longitude) VALUES('TEST','=Synthetic',17,78)",
  );
  const other = await insert(
    "wards(ward_code,name,latitude,longitude) VALUES('TEST2','Other test',17,78)",
  );
  const [{ id: demo }] = await query(
    "SELECT id FROM wards WHERE is_demo LIMIT 1",
  );
  const [{ id: admin }] = await query(
    "SELECT id FROM users WHERE role='ADMIN'",
  );
  const worker = {
    ...person,
    email: "analytics@example.org",
    wardId: ward,
    employeeCode: "W11",
  };
  await send("admin/workers", worker, a).expect(201);
  const w = (await login(worker)).body.data.accessToken;
  const [{ id: workerId }] = await query("SELECT id FROM worker_profiles");
  const ids = [];
  for (const [i, h] of [2, 4, 12, null, null, null, null, null].entries()) {
    ids.push(
      await insert(
        `complaints(complaint_number,citizen_id,ward_id,title,description,address,latitude,longitude,location_type,status,priority_level,created_at,resolved_at,duplicate_of_id)
 VALUES(?,?,?,'Synthetic','Private','SECRET ADDRESS',17,78,'OTHER',?,'CRITICAL',DATE_SUB(UTC_TIMESTAMP(),INTERVAL ? DAY),IF(? IS NULL,NULL,DATE_ADD(UTC_TIMESTAMP()-INTERVAL 2 DAY,INTERVAL ? HOUR)),?)`,
        [
          "TEST" + i,
          citizen.user.id,
          i === 5 ? demo : i === 6 ? other : ward,
          h ? "RESOLVED" : "OPEN",
          i === 7 ? 60 : 2,
          h,
          h,
          i === 4 ? ids[0] : null,
        ],
      ),
    );
  }
  await insert(
    "duplicate_matches(complaint_id,matched_complaint_id,image_hash_distance,geographical_distance_m,time_difference_minutes,similarity_score,verification_status) VALUES(?,?,1,10,5,92,'CONFIRMED')",
    [ids[0], ids[4]],
  );
  for (const [i, key] of [ids[0], ids[1]].entries()) {
    const img = await insert(
      `complaint_images(complaint_id,storage_path,ai_status,ai_attempt,assessment) VALUES(?,'private','COMPLETED',UUID(),JSON_OBJECT('suspected_dumping',CAST('true' AS JSON)))`,
      [key],
    );
    const [{ attempt }] = await query(
      "SELECT ai_attempt attempt FROM complaint_images WHERE id=?",
      [img],
    );
    await patch(
      "admin/ai/review/" + img,
      {
        attempt,
        decision: "APPROVED",
        note: "Fixture",
        ...(i ? {} : { dumpingConfirmed: true, verifiedMaterial: "METAL" }),
      },
      a,
    ).expect(200);
  }
  for (const [i, status] of ["COMPLETED", "ASSIGNED"].entries())
    await insert(
      `collection_tasks(task_number,complaint_id,worker_id,assigned_by,priority_level,status,scheduled_at,started_at,completed_at) VALUES(?,?,?,?,'HIGH',?,NOW(),IF(?=0,NOW()-INTERVAL 45 MINUTE,NULL),IF(?=0,NOW(),NULL))`,
      ["T" + i, ids[i ? 3 : 0], workerId, admin, status, i, i],
    );
  for (const i of [0, 1]) {
    const bin = await insert(
      `waste_bins(bin_code,name,ward_id,latitude,longitude,capacity_kg,current_fill_level,fill_source,waste_type,status) VALUES(?,'Test',?,17,78,100,70,'MANUAL','MIXED','ACTIVE')`,
      ["BIN" + i, ward],
    );
    if (i) continue;
    const reading = await insert(
      "bin_readings(bin_id,capacity_kg,area_type,fill_level,recorded_at,data_source) VALUES(?,100,'OTHER',70,NOW(),'MANUAL')",
      [bin],
    );
    for (const h of [24, 48])
      await insert(
        `bin_predictions(bin_id,predicted_fill_level,prediction_target_at,model_version,data_source,reading_id,horizon_hours,risk_level) VALUES(?,?,DATE_ADD(NOW(),INTERVAL ? HOUR),'fixture','MANUAL',?,?,?)`,
        [
          bin,
          h === 24 ? 86 : 99,
          h === 24 ? 24 : -1,
          reading,
          h,
          h === 24 ? "HIGH" : "CRITICAL",
        ],
      );
  }
  const run = await insert(
    "hotspot_runs(actor_id,started_at,ended_at,eps_metres,min_samples,analyzed_count,noise_count,version,data_source) VALUES(?,NOW()-INTERVAL 30 DAY,NOW(),250,3,3,0,'test','OBSERVED')",
    [admin],
  );
  const cluster = await insert(
    `waste_hotspots(ward_id,cluster_identifier,latitude,longitude,radius_m,complaint_count,risk_score,risk_level,analysis_period_start,analysis_period_end,model_version,data_source,run_id,properties) VALUES(?,'H1',17,78,90,3,60,'HIGH',NOW()-INTERVAL 30 DAY,NOW(),'test','OBSERVED',?,?)`,
    [
      ward,
      run,
      JSON.stringify({
        active: 1,
        resolved: 2,
        days7: 3,
        days30: 3,
        days90: 3,
        recurring: false,
        trend: "INCREASING",
      }),
    ],
  );
  for (const id of [ids[0], ids[1], ids[3]])
    await insert("hotspot_members VALUES(?,?)", [cluster, id]);
  await insert(
    "priority_scores(complaint_id,actor_id,score,level,breakdown) VALUES(?,?,85,'CRITICAL',?)",
    [
      ids[3],
      admin,
      JSON.stringify({
        missing: ["quantity", "overflow"],
        dataSource: "OBSERVED",
      }),
    ],
  );
  await insert(
    "priority_overrides(complaint_id,actor_id,level,reason) VALUES(?,?,'CRITICAL','Test')",
    [ids[3], admin],
  );
  const vehicle = await insert(
    "vehicles(registration_number,vehicle_type,capacity_kg,status,assigned_worker_id) VALUES('Test','Truck',50,'AVAILABLE',?)",
    [workerId],
  );
  const depot = await insert(
    "depots(name,address,latitude,longitude,is_active,is_demo) VALUES('Test','Private',17,78,1,0)",
  );
  for (const [b, m, road, sim] of [
    [1000, 500, false, false],
    [9000, 8000, false, false],
    [null, 900, false, false],
    [5000, 4000, true, false],
    [1000, 100, false, true],
  ]) {
    const routeRun = await insert(
      "route_runs(actor_id,start_id,end_id,is_demo,parameters,result) VALUES(?,?,?,?,?,?)",
      [
        admin,
        depot,
        depot,
        sim,
        JSON.stringify({
          stops: [{ wardId: ward }],
          vehicles: [{ id: 1, capacity: 50 }],
        }),
        JSON.stringify({
          source: road ? "ROAD_NETWORK" : "HAVERSINE_ESTIMATE",
          metres: m,
          durationSeconds: 900,
          baselineMetres: b,
          savedMetres: b == null ? null : b - m,
          routes: [{ vehicleId: 1, keys: ["C1"], kg: 25 }],
          unassigned: [{ reason: "EXCEEDS_CAPACITY" }],
        }),
      ],
    );
    if (road)
      await insert(
        "collection_routes(worker_id,vehicle_id,created_by,route_date,depot_latitude,depot_longitude,total_distance_km,estimated_duration_minutes,baseline_distance_km,total_load_kg,optimization_method,distance_source,status,run_id) VALUES(?,?,?,UTC_DATE(),17,78,4,15,5,25,'fixture','ROAD_NETWORK','COMPLETED',?)",
        [workerId, vehicle, admin, routeRun],
      );
  }
  for (const status of ["COLLECTED", "COMPLETED"]) {
    const listing = await insert(
      `recycling_listings(citizen_id,ward_id,title,description,material_type,quantity_kg,latitude,longitude,address,status) VALUES(?,?,'Test','Test','PAPER',20,17,78,'SECRET ADDRESS',?)`,
      [citizen.user.id, ward, status],
    );
    await insert(
      "recycling_requests(listing_id,requested_by,requested_quantity_kg,status,municipal,actual_kg,verified_by,completed_at) VALUES(?,?,20,?,1,10.125,?,IF(? IS NULL,NULL,NOW()))",
      [
        listing,
        citizen.user.id,
        status,
        status === "COMPLETED" ? admin : null,
        status === "COMPLETED" ? admin : null,
      ],
    );
    for (const event of ["CREATE", "EDIT"])
      await insert(
        "recycling_history(listing_id,actor_id,event,status) VALUES(?,?,?,'PENDING')",
        [listing, admin, event],
      );
  }
  if (process.env.TEST_BENCHMARK === "1") {
    const [size] = await query(
      "SELECT (SELECT COUNT(*) FROM complaints) reports,(SELECT COUNT(*) FROM waste_bins) bins,(SELECT COUNT(*) FROM collection_tasks) tasks,(SELECT COUNT(*) FROM recycling_listings) listings,(SELECT COUNT(*) FROM route_runs) plans",
    );
    const times = [];
    let errors = 0;
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let n = 0; n < 15; n++) {
          const start = performance.now();
          try {
            const r = await read();
            assert.equal(r.complaints.summary.total, 5);
          } catch {
            errors++;
          }
          times.push(performance.now() - start);
        }
      }),
    );
    times.sort((a, b) => a - b);
    console.log(
      "Local benchmark",
      JSON.stringify({
        size,
        requests: times.length,
        errors,
        p50: times[29],
        p95: times[56],
        max: times.at(-1),
      }),
    );
    assert.equal(errors, 0);
  }
  if (process.env.TEST_BROWSER === "1")
    return (await import("./browser-checks.js")).browserChecks(
      app,
      env,
      person,
    );
  await t.test("custom UTC dates and parameterized date plans", async () => {
    const day = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const d = await read("overview?from=" + day + "&to=" + day);
    assert.equal(d.complaints.summary.total, 5);
    assert.equal(d.routes.summary.plans, 0);
    assert.equal(d.complaints.daily.length, 1);
    for (const [table, col] of [
      ["collection_tasks", "created_at"],
      ["complaints", "resolved_at"],
      ["collection_tasks", "completed_at"],
      ["route_runs", "created_at"],
      ["recycling_listings", "created_at"],
    ]) {
      const [plan] = await query(
        "EXPLAIN SELECT COUNT(*) FROM " +
          table +
          " WHERE " +
          (table === "route_runs" ? "is_demo=0 AND " : "") +
          col +
          ">=? AND " +
          col +
          "<?",
        [day, new Date()],
      );
      assert.ok(plan.possible_keys);
    }
  });
  const all = await read(),
    filtered = await read("overview?wardId=" + ward);
  await t.test(
    "independent incident cohorts, median, review facts and age",
    () => {
      const x = filtered.complaints.summary;
      assert.equal(x.total, 4);
      assert.equal(x.duplicates, 1);
      assert.equal(x.pending, 1);
      assert.equal(x.resolutionPct, 75);
      assert.equal(x.meanHours, 6);
      assert.equal(x.medianHours, 4);
      assert.equal(x.suspected, 2);
      assert.equal(x.confirmed, 1);
      assert.equal(filtered.complaints.materials[0].material, "METAL");
      assert.equal(all.complaints.summary.total, 5);
      assert.equal(all.complaints.summary.resolutionPct, 60);
      assert.equal(all.hotspots.summary.activeHotspots, 1);
      assert.equal(filtered.complaints.missingFactors[0].quantity, 1);
      assert.equal(x.overrides, 1);
      assert.equal(x.critical, 2);
      assert.equal(filtered.complaints.reviews[0].pairs, 1);
    },
  );
  await t.test(
    "forecast horizon eligibility, demo and date filters",
    async () => {
      assert.equal(all.bins.summary.activeBins, 2);
      assert.equal(all.bins.summary.missingReadings, 1);
      assert.equal(all.bins.readings[0].forecast24Pct, 86);
      assert.equal(all.bins.readings[0].forecast48Pct, null);
      assert.equal(
        (await read("overview?mode=demo")).complaints.summary.total,
        1,
      );
      assert.equal(
        (await read("complaints?days=90")).complaints.summary.total,
        6,
      );
    },
  );
  await t.test("verified weight counted once and task timestamps", () => {
    assert.equal(all.recycling.summary.verifiedKg, 10.125);
    assert.equal(all.recycling.summary.completionPct, 50);
    assert.equal(all.recycling.monthly[0].verifiedKg, 10.125);
    assert.equal(all.workers.summary.meanMinutes, 45);
    assert.equal(all.workers.summary.completionPct, 50);
  });
  await t.test("comparable totals by distance source", () => {
    const r = filtered.routes;
    assert.equal(r.summary.plans, 4);
    assert.equal(r.summary.completedRoutes, 1);
    assert.equal(r.summary.activeVehicles, 1);
    assert.equal(r.summary.assignedStops, 4);
    assert.equal(r.summary.utilizationPct, 50);
    assert.equal(
      r.distances.find((x) => x.source === "HAVERSINE_ESTIMATE").reductionPct,
      15,
    );
    assert.equal(
      r.distances.find((x) => x.source === "ROAD_NETWORK").reductionPct,
      20,
    );
  });
  await t.test(
    "admin only, safe CSV, offline reporting and validation",
    async () => {
      await get("health/ai").expect(503);
      for (const path of ["overview", "export?report=wards"]) {
        await get(root + path).expect(401);
        for (const token of [w, c]) await get(root + path, token).expect(403);
      }
      for (const input of [
        "wardId=1%20OR%201=1",
        "wardId=999999",
        "from=2026-01-01",
        "from=2026-02-02&to=2026-01-01",
        "days=42",
        "mode=bad",
      ])
        await get(root + "overview?" + input, a).expect(400);
      for (const report of [
        "wards",
        "complaints",
        "workers",
        "bins",
        "routes",
        "recycling",
      ]) {
        const res = await get(
          root + "export?report=" + report + "&wardId=" + ward,
          a,
        ).expect(200);
        assert.match(res.text, /"'=Synthetic"/);
        assert.doesNotMatch(res.text, /SECRET ADDRESS|example.org|Other test/);
      }
    },
  );
}
