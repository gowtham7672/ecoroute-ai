import { useState } from "react";
import { Link } from "react-router-dom";
import {
  MapContainer,
  Polyline,
  TileLayer,
  Marker,
  Tooltip,
} from "react-leaflet";
import { divIcon } from "leaflet";
import { Load } from "../hooks/data";
import { Action, Choice } from "../components/CollectionForms";
import {
  Card,
  Button,
  Select,
  Input,
  StatCard,
  EmptyState,
  Badge,
} from "../components/ui";

const root = "/admin/routes";
const colors = [
  "#047857",
  "#1d4ed8",
  "#a21caf",
  "#b45309",
  "#be123c",
  "#334155",
];
const km = (m) => (m / 1000).toFixed(3) + " km";
const source = (s) =>
  s === "ROAD_NETWORK"
    ? "OSRM road network"
    : "Haversine estimate · straight lines only";
function MapView({ routes }) {
  if (!routes.length) return null;
  return (
    <Card>
      <h2>Route map</h2>
      <p>
        {routes.some((r) => r.geometrySource !== "ROAD_NETWORK")
          ? "Dashed lines are straight-line estimates. Use local directions for driving."
          : "Road geometry from OSRM."}
      </p>
      <MapContainer
        className="h-80 rounded-xl isolate mt-3"
        bounds={routes.flatMap((r) => r.geometry)}
        boundsOptions={{ padding: [30, 30], maxZoom: 16 }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="© OpenStreetMap contributors"
        />
        {routes.map((r, i) => (
          <Polyline
            key={i}
            positions={r.geometry}
            pathOptions={{
              color: colors[i],
              weight: 4,
              dashArray:
                r.geometrySource === "ROAD_NETWORK" ? undefined : "7 7",
            }}
          />
        ))}
        {routes.flatMap((r, i) =>
          r.stops.map((s, j) => (
            <Marker
              key={i + "-" + j}
              position={[+s.latitude, +s.longitude]}
              title={s.name}
              icon={divIcon({
                className: "",
                iconSize: [28, 28],
                html:
                  '<b style="display:grid;place-items:center;color:white;border:2px solid white;border-radius:50%;height:28px;background:' +
                  colors[i] +
                  '">' +
                  (j + 1) +
                  "</b>",
              })}
            >
              <Tooltip>
                {s.name} · {s.priority}
              </Tooltip>
            </Marker>
          )),
        )}
      </MapContainer>
    </Card>
  );
}
function Worker() {
  const [rev, refresh] = useState(0);
  return (
    <div className="stack">
      <Button onClick={() => refresh(rev + 1)}>Refresh progress</Button>
      <Load key={rev} url="/worker/routes">
        {(rows) =>
          rows.length ? (
            rows.map((r) => (
              <div key={r.id} className="stack">
                <Card>
                  <Badge>{r.status}</Badge>
                  <h2>
                    {r.registration} · Route #{r.id}
                  </h2>
                  <p>
                    {r.startName} → {r.endName}
                  </p>
                  <p>
                    {r.distance} km · {r.minutes} min · {r.kg} kg ·{" "}
                    {source(r.source)}
                  </p>
                  <strong>
                    {r.stops.filter((s) => s.status === "COMPLETED").length} of{" "}
                    {r.stops.length} stops completed
                  </strong>
                </Card>
                {r.status !== "COMPLETED" && (
                  <MapView
                    routes={[
                      {
                        geometry: r.geometry.line,
                        geometrySource: r.geometry.source,
                        stops: r.stops,
                      },
                    ]}
                  />
                )}
                <Card>
                  <ol className="stack">
                    {r.stops.map((s) => (
                      <li key={s.id}>
                        <strong>
                          {s.position}. {s.name}
                        </strong>{" "}
                        · {s.priority} · {s.kg} kg
                        <p>
                          {s.status} ·{" "}
                          <Link
                            className="textlink"
                            to={"/worker/tasks/" + s.id}
                          >
                            Task and evidence
                          </Link>
                        </p>
                      </li>
                    ))}
                  </ol>
                </Card>
              </div>
            ))
          ) : (
            <EmptyState>No published routes yet.</EmptyState>
          )
        }
      </Load>
    </div>
  );
}
function Fleet({ table, data, demo, done }) {
  const [key, set] = useState(0);
  const vehicle = table === "vehicles",
    kind = vehicle ? "vehicle" : "depot";
  const row = data[table].find((r) => r.id === key);
  return (
    <Card>
      <details>
        <summary className="cursor-pointer font-semibold">
          Manage {table}
        </summary>
        <div className="stack mt-3">
          <Select
            label={"Choose " + kind}
            value={key}
            onChange={(e) => set(+e.target.value)}
          >
            <option value={0}>New {kind}</option>
            {data[table].map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} {r.active ? "" : "· Inactive"}
              </option>
            ))}
          </Select>
          <Action
            key={key}
            url={root + "/" + table + (key ? "/" + key : "")}
            method={key ? "put" : "post"}
            label={"Save " + kind}
            done={done}
            prepare={(f) => ({
              ...Object.fromEntries(f),
              demo,
              active: f.has("active"),
              ...(vehicle
                ? {
                    capacity: +f.get("capacity"),
                    workerId: +f.get("workerId") || null,
                  }
                : {
                    latitude: +f.get("latitude"),
                    longitude: +f.get("longitude"),
                  }),
            })}
          >
            <Input required name="name" label="Name" defaultValue={row?.name} />
            {vehicle ? (
              <>
                <Input
                  name="registration"
                  required
                  label="Registration number"
                  defaultValue={row?.registration}
                />
                <Input
                  name="type"
                  required
                  label="Vehicle type"
                  defaultValue={row?.type}
                />
                <Input
                  name="capacity"
                  label="Capacity (kg)"
                  required
                  type="number"
                  min=".001"
                  step=".001"
                  defaultValue={row?.capacity}
                />
                {!demo && (
                  <Select
                    label="Assigned worker"
                    name="workerId"
                    defaultValue={row?.workerId ?? ""}
                  >
                    <option value="">Unassigned</option>
                    {data.workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} · Ward {w.wardId}
                      </option>
                    ))}
                  </Select>
                )}
                <Choice
                  label="Availability"
                  name="status"
                  items={["AVAILABLE", "UNAVAILABLE", "MAINTENANCE"]}
                  defaultValue={row?.status}
                />
              </>
            ) : (
              <>
                <Input
                  required
                  label="Address"
                  name="address"
                  defaultValue={row?.address}
                />
                {["latitude", "longitude"].map((k, i) => (
                  <Input
                    required
                    key={k}
                    name={k}
                    label={i ? "Longitude" : "Latitude"}
                    type="number"
                    step="any"
                    min={i ? -180 : -90}
                    max={i ? 180 : 90}
                    defaultValue={row?.[k]}
                  />
                ))}
              </>
            )}
            <label>
              <input
                type="checkbox"
                name="active"
                defaultChecked={!row || !!row.active}
              />{" "}
              Active
            </label>
          </Action>
        </div>
      </details>
    </Card>
  );
}
function Plan({ run, done }) {
  const { id, status, parameters: p, result: r } = run;
  const stop = (k) => p.stops.find((s) => s.code === k);
  const routes = r.routes.map((a) => ({
    ...a,
    stops: a.keys.map(stop),
    v: p.vehicles.find((x) => x.id === a.vehicleId),
  }));
  return (
    <div className="stack">
      <Card>
        <Badge>
          {run.demo ? "DEMONSTRATION" : "OPERATIONAL"} · {status}
        </Badge>
        <h2>
          Plan #{id} · {r.status}
        </h2>
        <p>
          {p.start.name} → {p.end.name} · {source(r.source)} · Solver{" "}
          {r.solverMs} ms
        </p>
        <p>
          {r.baselineMetres == null
            ? "No comparable baseline"
            : "Baseline " +
              km(r.baselineMetres) +
              " · " +
              (r.savedMetres >= 0
                ? km(r.savedMetres) + " shorter or equal"
                : km(-r.savedMetres) + " longer")}
        </p>
      </Card>
      <div className="panels">
        <StatCard title="Optimized distance" value={km(r.metres)} />
        <StatCard
          title="Fleet minutes incl. service"
          value={Math.ceil(r.durationSeconds / 60)}
        />
        <StatCard title="Assigned demand" value={r.kg + " kg"} />
      </div>
      {!!r.unassigned.length && (
        <Card>
          <h2>Unassigned stops</h2>
          {r.unassigned.map((s) => (
            <p key={s.key}>
              {stop(s.key).priority} · {stop(s.key).name} ·{" "}
              {s.reason.replaceAll("_", " ")}
            </p>
          ))}
        </Card>
      )}
      <MapView routes={routes} />
      {routes.map((a, i) => (
        <Card key={a.vehicleId}>
          <h2 style={{ color: colors[i] }}>
            {a.v.registration} · {a.v.worker ?? "Demo"}
          </h2>
          <p>
            {a.kg} / {a.v.capacity} kg · {a.utilization}% · {km(a.metres)} ·{" "}
            {Math.ceil(a.durationSeconds / 60)} min
          </p>
          <ol>
            {a.stops.map((s, j) => (
              <li key={s.code}>
                {j + 1}. {s.name} · {s.kg} kg · <Badge>{s.priority}</Badge>
              </li>
            ))}
          </ol>
        </Card>
      ))}
      {["DRAFT", "ASSIGNED", "PUBLISHED"].includes(status) && (
        <Card>
          <div className="panels">
            {!run.demo && routes.length > 0 && status !== "PUBLISHED" && (
              <Action
                url={
                  root +
                  "/" +
                  id +
                  (status === "DRAFT" ? "/assign" : "/publish")
                }
                confirm
                label={status === "DRAFT" ? "Assign routes" : "Publish routes"}
                done={done}
              />
            )}
            <Action
              url={root + "/" + id + "/cancel"}
              confirm
              label="Cancel plan"
              done={done}
            />
          </div>
          <p>
            Cancellation keeps existing collection tasks. Generate a new draft
            below to replan.
          </p>
        </Card>
      )}
    </div>
  );
}
function Generate({ data, demo, done }) {
  const [selected, set] = useState([]);
  const omitted = data.candidates.filter(
    (s) =>
      ["CRITICAL", "URGENT"].includes(s.priority) && !selected.includes(s.code),
  );
  const fleet = data.vehicles.filter((v) => v.available),
    depots = data.depots.filter((d) => d.active);
  return (
    <Card>
      <h2>New route plan</h2>
      <p>
        {fleet.length} vehicles available · {data.candidates.length} eligible
        stops. Select up to six vehicles and 60 stops.
      </p>
      {!fleet.length || !depots.length || !data.candidates.length ? (
        <EmptyState>
          Add an active depot, an available vehicle{" "}
          {demo ? "" : "with a worker"} and eligible stops to begin.
        </EmptyState>
      ) : (
        <Action
          url={root + "/optimize"}
          method="post"
          label="Generate optimized routes"
          disabled={!selected.length}
          done={done}
          prepare={(f) => ({
            demo,
            startId: +f.get("startId"),
            endId: +f.get("endId"),
            serviceMinutes: +f.get("serviceMinutes"),
            vehicles: f.getAll("vehicle").map(Number),
            stops: selected.map((key) => ({
              key,
              ...(f.get(key)
                ? { kg: +f.get(key), note: f.get(key + "note") }
                : {}),
            })),
          })}
        >
          <div className="panels">
            {["startId", "endId"].map((k) => (
              <Select
                name={k}
                key={k}
                label={k === "startId" ? "Start depot" : "End depot"}
              >
                {depots.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            ))}
            <Input
              label="Service minutes per stop"
              type="number"
              name="serviceMinutes"
              min="0"
              max="120"
              defaultValue="5"
              required
            />
          </div>
          <h3>Available vehicles</h3>
          {fleet.map((v) => (
            <label key={v.id}>
              <input type="checkbox" name="vehicle" value={v.id} />{" "}
              {v.registration} · {v.capacity} kg ·{" "}
              {demo ? "Demo" : v.worker + " · Ward " + v.wardId}
            </label>
          ))}
          {!!omitted.length && (
            <strong role="status" className="text-red-800">
              {omitted.length} critical or urgent stops outside selection
            </strong>
          )}
          <h3>Collection stops · {selected.length} selected</h3>
          {data.candidates.map((s) => (
            <div key={s.code} className="border-t border-line pt-3">
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(s.code)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...selected, s.code]
                        : selected.filter((k) => k !== s.code),
                    )
                  }
                />{" "}
                {s.code} · {s.name} · Ward {s.wardId} ·{" "}
                <Badge>{s.priority}</Badge>{" "}
                {s.score != null && "Score " + s.score}{" "}
                {s.risk && "Forecast " + s.risk}
              </label>
              <p>
                {s.kg
                  ? s.kg + " kg estimated"
                  : "Demand missing · review required"}{" "}
                {s.taskId && "· Task #" + s.taskId + " · Worker #" + s.workerId}
              </p>
              {selected.includes(s.code) && !s.kg && (
                <div className="panels">
                  <Input
                    label="Demand (kg)"
                    name={s.code}
                    type="number"
                    min=".001"
                    step=".001"
                    required
                  />
                  <Input
                    label="Estimate basis"
                    name={s.code + "note"}
                    required
                    maxLength={500}
                  />
                </div>
              )}
            </div>
          ))}
        </Action>
      )}
    </Card>
  );
}
export default function Planning({ worker }) {
  const [demo, mode] = useState(false),
    [rev, refresh] = useState(0),
    [id, open] = useState(null);
  if (worker) return <Worker />;
  const reload = () => refresh(rev + 1);
  return (
    <div className="stack">
      <Card>
        <div className="flex flex-wrap gap-3">
          {[false, true].map((m) => (
            <Button
              key={String(m)}
              className={m === demo ? "action" : "status"}
              aria-pressed={m === demo}
              onClick={() => {
                mode(m);
                open(null);
              }}
            >
              {m ? "Demonstration" : "Operational"}
            </Button>
          ))}
        </div>
        <p>
          {demo
            ? "Demonstration only · No dispatch or task creation."
            : "Operational planning · Demo inventory excluded. Forecast model trained on simulated data."}
        </p>
      </Card>
      <Load key={rev} url={root + "?demo=" + demo}>
        {(data) => (
          <>
            <div className="panels">
              {["vehicles", "depots"].map((t) => (
                <Fleet
                  key={t}
                  table={t}
                  data={data}
                  demo={demo}
                  done={reload}
                />
              ))}
            </div>
            <Card>
              <Select
                label="Saved plans"
                value={id ?? ""}
                onChange={(e) => open(+e.target.value || null)}
              >
                <option value="">Choose a plan</option>
                {data.runs.map((r) => (
                  <option value={r.id} key={r.id}>
                    #{r.id} · {r.status} ·{" "}
                    {new Date(r.createdAt).toLocaleString()}
                  </option>
                ))}
              </Select>
            </Card>
            {id && (
              <Load url={root + "/" + id}>
                {(run) => <Plan run={run} done={reload} />}
              </Load>
            )}
            <Generate
              data={data}
              demo={demo}
              done={(r) => {
                open(r.id);
                reload();
              }}
            />
          </>
        )}
      </Load>
    </div>
  );
}
