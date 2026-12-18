import { useState } from "react";
import { Link } from "react-router-dom";
import {
  MapContainer,
  Circle,
  CircleMarker,
  TileLayer,
  Tooltip,
} from "react-leaflet";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip as ChartTip,
} from "recharts";
import { Load } from "../hooks/data";
import { Action, Choice, Ward } from "../components/CollectionForms";
import {
  Card,
  Button,
  Select,
  Input,
  StatCard,
  DataTable,
  EmptyState,
} from "../components/ui";

const url = "/admin/hotspots";
const colors = {
  LOW: "#047857",
  MEDIUM: "#a16207",
  HIGH: "#c2410c",
  CRITICAL: "#be123c",
};
const time = (v) => new Date(v).toLocaleString();
const point = (c) => [c.latitude, c.longitude];
function Results({ clusters, run }) {
  const [risk, filter] = useState(""),
    [id, choose] = useState(null);
  const rows = clusters.filter((c) => !risk || risk === c.risk);
  const selected = rows.find((c) => c.id === id) ?? rows[0];
  return (
    <>
      <Card>
        <div className="panels">
          <div>
            <h2>
              Run #{run.id} · {run.source}
            </h2>
            <p>
              {time(run.start)} to {time(run.end)} (exclusive) ·{" "}
              {run.wardId ? "Ward #" + run.wardId : "All wards"}
            </p>
            <p>
              {run.analyzed} reports · {run.noise} outside clusters ·{" "}
              {run.epsMetres} m · Minimum {run.minSamples}
            </p>
          </div>
          <Choice
            label="Filter results by risk"
            items={Object.keys(colors)}
            blank="All levels"
            value={risk}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
      </Card>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Hotspots" value={rows.length} />
        <StatCard
          title="High or critical"
          value={rows.filter((c) => c.score >= 60).length}
        />
        <StatCard
          title="Active in hotspots"
          value={rows.reduce((n, c) => n + c.active, 0)}
        />
        <StatCard
          title="Recurring locations"
          value={rows.filter((c) => c.recurring).length}
        />
      </div>
      {!selected ? (
        <EmptyState>No hotspots match this selection.</EmptyState>
      ) : (
        <>
          <div className="panels">
            <Card>
              <h2>Cluster extent</h2>
              <p>Choose a marker or use the list below.</p>
              <MapContainer
                key={risk}
                bounds={rows.map(point)}
                boundsOptions={{ maxZoom: 15, padding: [30, 30] }}
                className="h-80 isolate rounded-xl mt-3"
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution="© OpenStreetMap contributors"
                />
                {rows.map((c) => (
                  <Circle
                    key={c.id}
                    center={point(c)}
                    radius={c.radius}
                    pathOptions={{ color: colors[c.risk], weight: 2 }}
                  />
                ))}
                {rows.map((c) => (
                  <CircleMarker
                    key={c.id}
                    center={point(c)}
                    radius={c === selected ? 11 : 7}
                    pathOptions={{
                      color: "white",
                      fillColor: colors[c.risk],
                      fillOpacity: 1,
                    }}
                    eventHandlers={{ click: () => choose(c.id) }}
                  >
                    <Tooltip>
                      {c.identifier} · {c.risk} · {c.count} reports
                    </Tooltip>
                  </CircleMarker>
                ))}
              </MapContainer>
            </Card>
            <Card>
              <h2>{selected.identifier} · Report frequency</h2>
              <p>
                {selected.trend} compared with the previous week ·{" "}
                {selected.recurring ? "Recurring" : "Single week"}
              </p>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={[
                    ["Prior 7d", selected.previous7],
                    ["7d", selected.days7],
                    ["30d", selected.days30],
                    ["90d", selected.days90],
                  ].map(([period, reports]) => ({ period, reports }))}
                >
                  <XAxis dataKey="period" fontSize={11} interval={0} />
                  <YAxis allowDecimals={false} width={32} />
                  <ChartTip />
                  <Bar dataKey="reports" fill="#047857" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <p>
                Previous week {selected.previous7} · Last 7 / 30 / 90 days
                ending at run cutoff {selected.days7} / {selected.days30} /{" "}
                {selected.days90}
              </p>
            </Card>
          </div>
          <Card>
            <DataTable
              rows={rows}
              columns={{
                Cluster: (c) => (
                  <Button
                    aria-pressed={selected === c}
                    onClick={() => choose(c.id)}
                  >
                    {c.identifier}
                  </Button>
                ),
                Risk: (c) => (
                  <strong style={{ color: colors[c.risk] }}>
                    {c.risk} · {c.score}
                  </strong>
                ),
                Reports: (c) => c.count,
                Active: (c) => c.active,
                Resolved: (c) => c.resolved,
                Trend: (c) => c.trend,
                "Ward IDs": (c) => c.wards.join(", "),
                Latest: (c) => time(c.last),
              }}
            />
          </Card>
          <Card>
            <h2>{selected.identifier} · Associated complaints</h2>
            <p>
              {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)} ·
              Radius {selected.radius} m ·{" "}
              {selected.knownKg == null
                ? "Weight unavailable"
                : selected.knownKg.toFixed(2) +
                  " kg across " +
                  selected.weighted +
                  " reports including " +
                  selected.estimates +
                  " estimates"}
            </p>
            <Load url={url + "/" + selected.id + "/complaints"}>
              {(members) => (
                <DataTable
                  rows={members}
                  columns={{
                    Complaint: (r) => (
                      <Link
                        className="textlink"
                        to={"/admin/complaints/" + r.id}
                      >
                        {r.number}
                      </Link>
                    ),
                    Title: (r) => r.title,
                    Ward: (r) => r.ward,
                    "Current status": (r) => r.status,
                    Reported: (r) => time(r.createdAt),
                  }}
                />
              )}
            </Load>
          </Card>
        </>
      )}
    </>
  );
}
export default function Hotspots() {
  const [rev, refresh] = useState(0),
    [custom, toggle] = useState(false);
  return (
    <Load key={rev} url={url + "/latest"}>
      {({ run, clusters, defaults }) => (
        <div className="stack">
          <Card>
            <h2>Find recurring waste reports</h2>
            <p>
              Historical patterns only. DBSCAN uses a neighborhood of{" "}
              {defaults.epsMetres} m and at least {defaults.minSamples} reports.
            </p>
            <Action
              label="Generate analysis"
              method="post"
              url={url + "/analyze"}
              done={() => refresh(rev + 1)}
              prepare={(f) => ({
                ...(f.get("wardId") && { wardId: Number(f.get("wardId")) }),
                ...(custom
                  ? { from: f.get("from"), to: f.get("to") }
                  : { days: Number(f.get("days")) }),
              })}
            >
              <div className="panels">
                <Ward filter />
                <Select
                  label="Period"
                  name="days"
                  defaultValue={custom ? "custom" : defaults.days}
                  onChange={(e) => toggle(e.target.value === "custom")}
                >
                  {[...new Set([7, 30, 90, defaults.days])].map((d) => (
                    <option key={d} value={d}>
                      {d} days
                    </option>
                  ))}
                  <option value="custom">Custom dates</option>
                </Select>
              </div>
              {custom && (
                <div className="panels">
                  <Input type="date" name="from" required label="From (UTC)" />
                  <Input type="date" name="to" required label="Through (UTC)" />
                </div>
              )}
            </Action>
          </Card>
          {run ? (
            <Results clusters={clusters} run={run} />
          ) : (
            <EmptyState>
              Generate the first analysis to see hotspots.
            </EmptyState>
          )}
        </div>
      )}
    </Load>
  );
}
