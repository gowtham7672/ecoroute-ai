import { useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  MapContainer,
  TileLayer,
  Circle,
  CircleMarker,
  Tooltip as MapTip,
} from "react-leaflet";
import { Card, EmptyState, Select } from "./ui";
const colors = [
  "#047857",
  "#1d4ed8",
  "#b45309",
  "#be123c",
  "#6d28d9",
  "#475569",
  "#0e7490",
];
const risk = {
  LOW: colors[0],
  MEDIUM: colors[2],
  HIGH: "#c2410c",
  CRITICAL: colors[3],
};
export const title = (k) =>
  k
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/Pct/g, "%")
    .replace(/Kg/g, "kg")
    .replace(/Km/g, "km")
    .replace(/^./, (c) => c.toUpperCase());
export function value(v) {
  if (v == null) return "Unavailable";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && v.match(/^\d{4}-\d\d-\d\dT/))
    return v.slice(0, 16).replace("T", " ") + " UTC";
  return String(v).replaceAll("_", " ");
}
export function Metrics({ data }) {
  return (
    <dl className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 my-4">
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="border-l-2 border-emerald-200 pl-3">
          <dt className="text-sm">{title(k)}</dt>
          <dd className="text-lg font-semibold text-ink">{value(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Table({ name, rows }) {
  if (!rows.length)
    return <EmptyState>No records for this selection.</EmptyState>;
  const keys = Object.keys(rows[0]);
  return (
    <div
      className="report-scroll max-h-96 overflow-auto"
      tabIndex={0}
      role="region"
      aria-label={name}
    >
      <table className="w-full text-left text-sm whitespace-nowrap">
        <caption className="sr-only">{name}</caption>
        <thead>
          <tr>
            {keys.map((k) => (
              <th scope="col" key={k}>
                {title(k)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k}>{value(r[k])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Plot({ name, rows, x, series, kind = "bar" }) {
  const Chart = kind === "line" ? LineChart : BarChart;
  const valid = rows.some((r) =>
    series.some((k) => r[k] != null && Number(r[k]) !== 0),
  );
  return (
    <Card>
      <h3>{name}</h3>
      {valid ? (
        <div aria-label={name} role="group" className="my-3">
          <ResponsiveContainer width="100%" height={260}>
            {kind === "pie" ? (
              <PieChart>
                <Pie
                  data={rows}
                  nameKey={x}
                  dataKey={series[0]}
                  innerRadius="48%"
                  outerRadius="78%"
                  isAnimationActive={false}
                >
                  {rows.map((r, i) => (
                    <Cell key={i} fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            ) : (
              <Chart
                data={rows}
                margin={{ top: 15, right: 14, bottom: 10, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey={x}
                  tick={{ fontSize: 10 }}
                  minTickGap={16}
                  tickFormatter={(v) => String(v).replaceAll("_", " ")}
                />
                <YAxis width={42} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {series.map((k, i) =>
                  kind === "line" ? (
                    <Line
                      dataKey={k}
                      name={title(k)}
                      key={k}
                      stroke={colors[i]}
                      strokeWidth={2}
                      dot={rows.length < 32}
                      isAnimationActive={false}
                    />
                  ) : (
                    <Bar
                      key={k}
                      dataKey={k}
                      name={title(k)}
                      fill={
                        risk[rows[0]?.risk] && rows.length === 1
                          ? risk[rows[0].risk]
                          : colors[i]
                      }
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    >
                      {x === "risk" &&
                        rows.map((r) => (
                          <Cell key={r.risk} fill={risk[r.risk]} />
                        ))}
                    </Bar>
                  ),
                )}
              </Chart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="my-4">No nonzero measurements to chart.</p>
      )}
      {!!rows.length && (
        <details className="mt-3">
          <summary className="textlink cursor-pointer">View data table</summary>
          <Table name={name} rows={rows} />
        </details>
      )}
    </Card>
  );
}
export function Trend({ name, data, series }) {
  const [period, set] = useState("daily");
  return (
    <div className="min-w-0 grid gap-2">
      <Select
        label={name + " interval"}
        value={period}
        onChange={(e) => set(e.target.value)}
      >
        {["daily", "weekly", "monthly"]
          .filter((k) => data[k])
          .map((k) => (
            <option key={k} value={k}>
              {title(k)}
            </option>
          ))}
      </Select>
      <Plot
        name={name}
        rows={data[period]}
        x={{ daily: "day", weekly: "week", monthly: "month" }[period]}
        series={series}
        kind="line"
      />
    </div>
  );
}
export function HotMap({ clusters }) {
  if (!clusters.length) return null;
  const point = (c) => [c.latitude, c.longitude];
  return (
    <MapContainer
      className="h-80 my-4 isolate rounded-xl"
      bounds={clusters.map(point)}
      boundsOptions={{ padding: [25, 25], maxZoom: 15 }}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="© OpenStreetMap contributors"
      />
      {clusters.map((c) => (
        <Circle
          key={c.cluster}
          center={point(c)}
          radius={c.radiusM}
          pathOptions={{ color: risk[c.risk] }}
        />
      ))}
      {clusters.map((c) => (
        <CircleMarker
          key={c.cluster}
          center={point(c)}
          radius={8}
          pathOptions={{
            fillColor: risk[c.risk],
            fillOpacity: 1,
            color: "white",
          }}
        >
          <MapTip>
            {c.cluster} · {c.risk} · {c.reports} reports
          </MapTip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
