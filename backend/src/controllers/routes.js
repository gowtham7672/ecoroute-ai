import { Router } from "express";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { authorize } from "../middleware/auth.js";
import { query, transaction } from "../repositories/database.js";
import { one, requireState, audit } from "../repositories/collections.js";
import { inventory, prepare } from "../repositories/routing.js";
import { optimize } from "../services/ai.js";
import { assignTask } from "./tasks.js";
import { text } from "../validators/collections.js";
import { id } from "../validators/auth.js";

export const planning = Router();
planning.use(authorize("ADMIN"));
const send = (res, data) => res.json({ success: true, data });
const kg = z.number().positive().max(999999999.999).multipleOf(0.001);
const base = { name: text(120), active: z.boolean(), demo: z.boolean() };
const models = {
  vehicles: [
    z.strictObject({
      ...base,
      registration: text(120),
      type: text(120),
      capacity: kg,
      workerId: id.nullable(),
      status: z.enum(["AVAILABLE", "UNAVAILABLE", "MAINTENANCE"]),
    }),
    "registration_number=?,vehicle_type=?,capacity_kg=?,assigned_worker_id=?,status=?",
    (v) => [v.registration, v.type, v.capacity, v.workerId, v.status],
  ],
  depots: [
    z.strictObject({
      ...base,
      address: text(500),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
    "address=?,latitude=?,longitude=?",
    (v) => [v.address, v.latitude, v.longitude],
  ],
};
for (const [table, [schema, sql, args]] of Object.entries(models)) {
  for (const edit of [false, true])
    planning[edit ? "put" : "post"](
      "/" + table + (edit ? "/:id" : ""),
      async (req, res) => {
        const v = schema.parse(req.body);
        const key = await transaction(async (db) => {
          const key = edit ? id.parse(req.params.id) : null;
          if (edit) {
            const row = await one(
              "SELECT is_demo FROM " + table + " WHERE id=? FOR UPDATE",
              [key],
              db,
            );
            requireState(!!row.is_demo === v.demo, "Mode cannot change.");
            if (table === "vehicles")
              requireState(
                !(
                  await query(
                    "SELECT 1 FROM route_claims WHERE resource_key=?",
                    ["V" + key],
                    db,
                  )
                ).length,
                "Vehicle in use.",
              );
          }
          if (v.workerId)
            requireState(
              !v.demo &&
                (await inventory(false, db)).workers.some(
                  (w) => w.id === v.workerId,
                ),
              "Choose an available worker.",
            );
          const result = await query(
            (edit ? "UPDATE " : "INSERT INTO ") +
              table +
              " SET name=?,is_active=?,is_demo=?," +
              sql +
              (edit ? " WHERE id=?" : ""),
            [v.name, v.active, v.demo, ...args(v), ...(edit ? [key] : [])],
            db,
          );
          await audit(
            db,
            req.user.id,
            edit ? "EDIT_FLEET" : "CREATE_FLEET",
            table,
            key ?? result.insertId,
          );
          return key ?? result.insertId;
        });
        send(res.status(edit ? 200 : 201), { id: key });
      },
    );
}
planning.get("/", async (req, res) => {
  const { demo } = z
    .strictObject({ demo: z.enum(["true", "false"]).optional() })
    .parse(req.query);
  const mode = demo === "true";
  send(res, {
    ...(await inventory(mode)),
    runs: await query(
      "SELECT id,status,created_at createdAt FROM route_runs WHERE is_demo=? ORDER BY id DESC",
      [mode],
    ),
  });
});
planning.get("/:id", async (req, res) =>
  send(
    res,
    await one(
      "SELECT id,status,is_demo demo,parameters,result,created_at createdAt FROM route_runs WHERE id=?",
      [id.parse(req.params.id)],
    ),
  ),
);
const request = z
  .strictObject({
    demo: z.boolean(),
    startId: id,
    endId: id,
    vehicles: z.array(id).min(1).max(6),
    stops: z
      .array(
        z
          .strictObject({
            key: z.string().regex(/^[BC][1-9]\d{0,9}$/),
            kg: kg.optional(),
            note: text(500).optional(),
          })
          .refine((s) => !!s.kg === !!s.note),
      )
      .min(1)
      .max(60),
    serviceMinutes: z.number().int().min(0).max(120).default(5),
  })
  .refine(
    (v) =>
      new Set(v.vehicles).size === v.vehicles.length &&
      new Set(v.stops.map((x) => x.key)).size === v.stops.length,
  );
planning.post("/optimize", async (req, res) => {
  const v = request.parse(req.body);
  const data = prepare(await inventory(v.demo), v);
  const result = await optimize(data, v.serviceMinutes);
  if (!result)
    return res
      .status(503)
      .json({
        success: false,
        error: "Route optimization unavailable. Retry later.",
      });
  const key = await transaction(async (db) => {
    const row = await query(
      "INSERT INTO route_runs(actor_id,start_id,end_id,is_demo,parameters,result) VALUES(?,?,?,?,?,?)",
      [
        req.user.id,
        v.startId,
        v.endId,
        v.demo,
        JSON.stringify({ request: v, ...data }),
        JSON.stringify(result),
      ],
      db,
    );
    await audit(db, req.user.id, "PLAN_ROUTES", "route_runs", row.insertId);
    return row.insertId;
  });
  send(res.status(201), { id: key });
});
async function publish(db, run, route, vehicle, actor) {
  const data = run.parameters;
  const stops = route.keys.map((key) => data.stops.find((s) => s.code === key));
  const started = stops.some((s) => s.taskStatus === "IN_PROGRESS");
  const { insertId } = await query(
    `INSERT INTO collection_routes(run_id,worker_id,vehicle_id,created_by,route_date,depot_latitude,depot_longitude,total_distance_km,estimated_duration_minutes,baseline_distance_km,total_load_kg,optimization_method,distance_source,route_geometry,status,capacity_kg,utilization)
 VALUES(?,?,?,?,UTC_DATE(),?,?,?,?,?,?,'OR-Tools CVRP',?,?,?,?,?)`,
    [
      run.id,
      vehicle.workerId,
      vehicle.id,
      actor,
      data.start.latitude,
      data.start.longitude,
      route.metres / 1000,
      Math.ceil(route.durationSeconds / 60),
      route.referenceMetres / 1000,
      route.kg,
      run.result.source,
      JSON.stringify({ line: route.geometry, source: route.geometrySource }),
      started ? "IN_PROGRESS" : "ASSIGNED",
      vehicle.capacity,
      route.utilization,
    ],
    db,
  );
  for (const [i, s] of stops.entries()) {
    const key = +s.code.slice(1);
    const task =
      s.taskId ??
      (await assignTask(
        db,
        {
          [s.code.startsWith("B") ? "binId" : "complaintId"]: key,
          workerId: vehicle.workerId,
          scheduledAt: new Date(),
          priority: s.priority,
        },
        actor,
        run.id,
      ));
    await query(
      "INSERT INTO route_stops(route_id,task_id,stop_order,latitude,longitude,demand_kg,status) VALUES(?,?,?,?,?,?,?)",
      [
        insertId,
        task,
        i + 1,
        s.latitude,
        s.longitude,
        s.kg,
        s.taskStatus ?? "ASSIGNED",
      ],
      db,
    );
  }
  return started;
}
planning.patch("/:id/:action", async (req, res) => {
  const action = z
    .enum(["assign", "publish", "cancel"])
    .parse(req.params.action);
  const key = id.parse(req.params.id),
    actor = req.user.id;
  z.strictObject({}).parse(req.body ?? {});
  const status = await transaction(async (db) => {
    const run = await one(
      "SELECT * FROM route_runs WHERE id=? FOR UPDATE",
      [key],
      db,
    );
    const data = run.parameters;
    let next;
    if (action === "cancel") {
      requireState(["DRAFT", "ASSIGNED", "PUBLISHED"].includes(run.status));
      await query(
        "UPDATE collection_routes SET status='CANCELLED' WHERE run_id=?",
        [key],
        db,
      );
      await query(
        "UPDATE route_stops s JOIN collection_routes r ON r.id=s.route_id SET s.status='CANCELLED' WHERE r.run_id=?",
        [key],
        db,
      );
      await query("DELETE FROM route_claims WHERE run_id=?", [key], db);
      next = "CANCELLED";
    } else {
      requireState(
        !run.is_demo &&
          run.result.routes.length &&
          run.status === (action === "assign" ? "DRAFT" : "ASSIGNED"),
      );
      // Lock selected records before checking the stored snapshot against current eligibility.
      for (const d of [data.start, data.end])
        await one("SELECT id FROM depots WHERE id=? FOR SHARE", [d.id], db);
      for (const v of data.vehicles) {
        await one("SELECT id FROM vehicles WHERE id=? FOR UPDATE", [v.id], db);
        await one(
          "SELECT w.id FROM worker_profiles w JOIN users u ON w.user_id=u.id WHERE w.id=? FOR UPDATE",
          [v.workerId],
          db,
        );
      }
      for (const s of data.stops) {
        await one(
          "SELECT id FROM " +
            (s.code.startsWith("C") ? "complaints" : "waste_bins") +
            " WHERE id=? FOR UPDATE",
          [+s.code.slice(1)],
          db,
        );
        if (s.taskId)
          await one(
            "SELECT id FROM collection_tasks WHERE id=? FOR UPDATE",
            [s.taskId],
            db,
          );
      }
      const current = prepare(await inventory(false, db, key), data.request);
      requireState(
        isDeepStrictEqual({ ...current, request: data.request }, data),
        "Planning inputs changed. Generate again.",
      );
      next = action === "assign" ? "ASSIGNED" : "PUBLISHED";
      for (const r of run.result.routes) {
        const v = data.vehicles.find((x) => x.id === r.vehicleId);
        if (action === "assign") {
          for (const resource of ["W" + v.workerId, "V" + v.id, ...r.keys])
            await query(
              "INSERT INTO route_claims(resource_key,run_id) VALUES(?,?)",
              [resource, key],
              db,
            );
        } else if (await publish(db, run, r, v, actor)) next = "IN_PROGRESS";
      }
    }
    await query("UPDATE route_runs SET status=? WHERE id=?", [next, key], db);
    await audit(db, actor, "ROUTE_" + action.toUpperCase(), "route_runs", key);
    return next;
  });
  send(res, { id: key, status });
});
export async function workerRoutes(req, res) {
  const rows = await query(
    `SELECT r.id,r.status,r.total_distance_km distance,r.estimated_duration_minutes minutes,r.total_load_kg kg,r.utilization,r.distance_source source,r.route_geometry geometry,v.registration_number registration,
 JSON_UNQUOTE(JSON_EXTRACT(a.parameters,'$.start.name')) startName,JSON_UNQUOTE(JSON_EXTRACT(a.parameters,'$.end.name')) endName
 FROM collection_routes r JOIN route_runs a ON r.run_id=a.id JOIN vehicles v ON v.id=r.vehicle_id JOIN worker_profiles w ON w.id=r.worker_id WHERE w.user_id=? AND r.status<>'CANCELLED' ORDER BY r.id DESC LIMIT 20`,
    [req.user.id],
  );
  for (const r of rows)
    r.stops = await query(
      `SELECT s.task_id id,s.stop_order position,s.status,s.latitude,s.longitude,s.demand_kg kg,t.priority_level priority,COALESCE(c.title,b.name) name FROM route_stops s JOIN collection_tasks t ON s.task_id=t.id LEFT JOIN complaints c ON c.id=t.complaint_id LEFT JOIN waste_bins b ON b.id=t.bin_id WHERE s.route_id=? ORDER BY s.stop_order`,
      [r.id],
    );
  send(res, rows);
}
