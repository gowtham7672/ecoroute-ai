import { useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Tooltip as Pin,
} from "react-leaflet";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  StatCard,
} from "../components/ui";
import { Choice, Action } from "../components/CollectionForms";
import { Load, message } from "../hooks/data";
import api from "../api/client";

const areas = ["RESIDENTIAL", "COMMERCIAL", "MARKET", "PUBLIC", "OTHER"];
const colors = {
  LOW: "#047857",
  MEDIUM: "#a16207",
  HIGH: "#c2410c",
  CRITICAL: "#b91c1c",
};
const date = (t) => new Date(t).toLocaleString();
const fmt = (x) => (x == null ? "No reading" : Number(x).toFixed(1) + "%");
function Risk({ value }) {
  const color = colors[value] ?? "#475569";
  return (
    <span
      className="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ color, backgroundColor: color + "12" }}
    >
      {value ?? "Unrated"}
    </span>
  );
}

function Reading({ bin, done }) {
  return (
    <Card>
      <h2>Record a manual reading</h2>
      <p className="mb-4">
        {bin.name} · {bin.code} · {Number(bin.capacity)} kg{" "}
        {Boolean(bin.demo) && <Badge>Demo bin</Badge>}
      </p>
      <Action
        key={bin.id}
        method="post"
        url={"/overflow/" + bin.id + "/readings"}
        label="Save reading"
        done={done}
        prepare={(f) => ({
          fill: Number(f.get("fill")),
          area: f.get("area"),
          ...(f.get("at")
            ? { recordedAt: new Date(f.get("at")).toISOString() }
            : {}),
        })}
      >
        <Choice
          items={areas}
          label="Area type"
          name="area"
          defaultValue={bin.area}
        />
        <Input
          name="fill"
          type="number"
          required
          min="0"
          max="100"
          step="0.01"
          label="Observed fill (%)"
        />
        <Input
          type="datetime-local"
          name="at"
          label="Observation time (local, defaults to now)"
          className="w-full min-w-0 border rounded-lg p-2"
        />
        <p className="text-sm">
          Enter observations in time order. Saving updates the bin’s current
          fill.
        </p>
      </Action>
    </Card>
  );
}

function History({ bin, source }) {
  return (
    <Card>
      <h2>Fill history</h2>
      <p>
        {bin.code} · {source} · Latest 360 observations
      </p>
      <Load url={"/overflow/" + bin.id + "/history?source=" + source}>
        {({ readings }) =>
          readings.length ? (
            <>
              <div className="h-60 mt-4 min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={readings.map((r) => ({
                      ...r,
                      time: Date.parse(r.at),
                    }))}
                    margin={{ right: 14, top: 8 }}
                  >
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="time"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(v) =>
                        new Date(v).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })
                      }
                      minTickGap={36}
                      fontSize={11}
                    />
                    <YAxis
                      domain={[0, 100]}
                      width={42}
                      tickFormatter={(v) => v + "%"}
                      fontSize={11}
                    />
                    <Tooltip
                      labelFormatter={date}
                      formatter={(v, k, p) => [
                        fmt(v),
                        p.payload.collection ? "Collected" : "Fill",
                      ]}
                    />
                    <Area
                      type="linear"
                      dataKey="fill"
                      stroke="#047857"
                      fill="#a7f3d0"
                      fillOpacity={0.65}
                      dot={readings.length < 10}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="text-sm">
                {readings.filter((r) => r.collection).length} collections in
                view · Last collection{" "}
                {bin.lastCollection ? date(bin.lastCollection) : "unknown"}
              </p>
              <details className="mt-3">
                <summary className="cursor-pointer textlink">
                  Reading log
                </summary>
                <div className="max-h-60 overflow-auto" tabIndex={0}>
                  {[...readings].reverse().map((r) => (
                    <p key={r.id} className="py-2 border-b border-line">
                      {date(r.at)} · {fmt(r.fill)}{" "}
                      {r.collection ? "· Collection" : ""}
                    </p>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <EmptyState>No readings for this bin.</EmptyState>
          )
        }
      </Load>
    </Card>
  );
}

function RiskMap({ rows, choose }) {
  return (
    <Card>
      <h2>Risk by location</h2>
      <p className="text-sm mb-3">
        Peak risk across both horizons · Gray means unrated
      </p>
      <MapContainer
        key={rows.map((b) => b.id).join(",")}
        bounds={rows.map((b) => [+b.latitude, +b.longitude])}
        boundsOptions={{ padding: [24, 24], maxZoom: 16 }}
        scrollWheelZoom={false}
        className="isolate h-72 rounded-xl"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {rows.map((b) => (
          <CircleMarker
            key={b.id}
            center={[+b.latitude, +b.longitude]}
            radius={9}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillOpacity: 1,
              fillColor: colors[b.risk] ?? "#64748b",
            }}
            eventHandlers={{ click: () => choose(b.id) }}
          >
            <Pin>
              {b.code} · {b.risk ?? "Unrated"}
            </Pin>
          </CircleMarker>
        ))}
      </MapContainer>
      <div className="flex flex-wrap gap-2 mt-3">
        {Object.keys(colors).map((level) => (
          <Risk key={level} value={level} />
        ))}
      </div>
    </Card>
  );
}

function Metrics() {
  return (
    <Card>
      <h2>Model evaluation</h2>
      <p>Held-out simulated bins and dates. Errors are in percentage points.</p>
      <Load url="/overflow/model-info">
        {(info) => (
          <div className="space-y-2 mt-3">
            {[24, 48].map((h) => {
              const m = info.metrics[h];
              return (
                <p key={h}>
                  <strong>{h} h</strong> · MAE {m.mae.toFixed(2)} · RMSE{" "}
                  {m.rmse.toFixed(2)} · R² {m.r2.toFixed(3)} · {m.samples}{" "}
                  samples
                </p>
              );
            })}
            <p className="text-sm">
              Medium, high and critical start at {info.thresholds.join("% / ")}
              %.
            </p>
            <small>{info.version} · SIMULATED training</small>
          </div>
        )}
      </Load>
    </Card>
  );
}

function Forecast({ bin, h }) {
  const p = bin.predictions.find((p) => p.horizon === h);
  if (!p) return "—";
  const expired = bin.source === "MANUAL" && Date.parse(p.target) <= Date.now();
  return (
    <span className="inline-flex items-center gap-2">
      <strong>{fmt(p.fill)}</strong>
      {expired ? "Expired" : <Risk value={p.risk} />}
    </span>
  );
}

export default function Overflow({ worker = false }) {
  const [source, setSource] = useState("MANUAL"),
    [area, setArea] = useState(""),
    [selected, choose] = useState(null);
  const [rev, refresh] = useState(0),
    [busy, wait] = useState(false),
    [notice, setNotice] = useState(""),
    [error, warn] = useState("");
  const simulated = source === "SIMULATED";
  async function run(bin) {
    wait(true);
    warn("");
    setNotice("");
    try {
      const { data } = await api.post(
        "/overflow/" + (bin ? bin.id + "/forecast" : "batch"),
        { source },
        { timeout: 60000 },
      );
      const n = data.data.filter((r) => r.status === "OK").length;
      setNotice(
        n +
          " of " +
          data.data.length +
          " bins forecast. " +
          (n < data.data.length ? "More history is needed for the rest." : ""),
      );
      refresh((v) => v + 1);
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="stack min-w-0 grid-cols-1">
      {!worker && (
        <div className="flex flex-wrap gap-2">
          {["MANUAL", "SIMULATED"].map((k) => (
            <button
              key={k}
              disabled={busy}
              type="button"
              aria-pressed={source === k}
              onClick={() => {
                setSource(k);
                choose(null);
                setArea("");
                warn("");
                setNotice("");
              }}
              className="rounded-full border border-line px-4 py-2 font-semibold aria-pressed:bg-ink aria-pressed:text-white"
            >
              {k === "MANUAL" ? "Manual readings" : "Simulated scenario"}
            </button>
          ))}
        </div>
      )}
      {simulated ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <strong>SIMULATED · Historical scenario</strong>
          <br />
          These readings, collections and forecasts use scenario dates. They do
          not describe current municipal conditions.
        </div>
      ) : (
        <p>
          {worker
            ? "Record observations for active bins in your assigned ward."
            : "Only manual observations and recorded collection resets are shown. Demo bins are marked."}
        </p>
      )}
      {!worker && (
        <p>
          Model trained on simulated data. Forecasts assume no collection for 24
          or 48 hours after the latest reading. At least three readings spanning
          two hours and a usable fill trend are required.
        </p>
      )}
      {error && <ErrorState>{error}</ErrorState>}
      <div role="status">{notice}</div>
      <Load key={rev} url={"/overflow?source=" + source}>
        {(rows) => {
          const filtered = rows.filter((b) => !area || b.area === area);
          const bin = filtered.find((b) => b.id === selected) ?? filtered[0];
          const count = (level) =>
            filtered.filter((b) => b.risk === level).length;
          const p = bin?.predictions[0];
          return (
            <>
              <div className="flex flex-wrap gap-4 items-end [&>button]:max-w-full">
                <Choice
                  items={areas}
                  blank="All areas"
                  label="Filter by area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                />
                {!worker && (
                  <Button
                    loading={busy}
                    disabled={!rows.length}
                    onClick={() => run(null)}
                  >
                    Forecast all bins ({rows.length})
                  </Button>
                )}
              </div>
              {!worker && (
                <div className="panels">
                  <StatCard title="Monitored bins" value={filtered.length}>
                    <p>
                      {filtered.filter((r) => r.fill != null).length} with
                      readings
                    </p>
                  </StatCard>
                  <StatCard title="High risk" value={count("HIGH")}>
                    <Risk value="HIGH" />
                  </StatCard>
                  <StatCard title="Critical risk" value={count("CRITICAL")}>
                    <Risk value="CRITICAL" />
                  </StatCard>
                </div>
              )}
              {bin ? (
                <>
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 items-start">
                    <Card>
                      <div className="stack grid-cols-1">
                        <Input
                          as="select"
                          label="Selected bin"
                          value={bin.id}
                          onChange={(e) => choose(+e.target.value)}
                        >
                          {filtered.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} · {b.name}
                            </option>
                          ))}
                        </Input>
                        <div>
                          <h2>{bin.name}</h2>
                          <p>
                            {bin.area} · {Number(bin.capacity)} kg ·{" "}
                            {bin.observedAt
                              ? date(bin.observedAt)
                              : "No observation"}
                          </p>
                        </div>
                        <div>
                          <strong>Current fill · {fmt(bin.fill)}</strong>
                          {bin.fill != null && (
                            <progress
                              className="block w-full mt-2 accent-emerald-700"
                              aria-label="Current fill"
                              max="100"
                              value={bin.fill}
                            />
                          )}
                        </div>
                        {!worker && (
                          <>
                            <div className="flex flex-wrap gap-6">
                              {[24, 48].map((h) => (
                                <div key={h}>
                                  <p>+{h} hours</p>
                                  <Forecast bin={bin} h={h} />
                                </div>
                              ))}
                            </div>
                            {p && (
                              <p className="text-sm">
                                {p.version} · Generated {date(p.generatedAt)}
                              </p>
                            )}
                            <Button disabled={busy} onClick={() => run(bin)}>
                              Forecast selected bin
                            </Button>
                          </>
                        )}
                      </div>
                    </Card>
                    {!worker ? (
                      <RiskMap rows={filtered} choose={choose} />
                    ) : null}
                    {!worker && <History bin={bin} source={source} />}
                    {!simulated && (
                      <Reading
                        bin={bin}
                        done={() => {
                          setArea("");
                          warn("");
                          setNotice("Manual reading saved.");
                          refresh((v) => v + 1);
                        }}
                      />
                    )}
                  </div>
                  {!worker && (
                    <Card>
                      <h2>Forecast register · {source}</h2>
                      <DataTable
                        rows={filtered}
                        columns={{
                          Bin: (b) => (
                            <button
                              className="textlink"
                              onClick={() => choose(b.id)}
                            >
                              {b.code}
                            </button>
                          ),
                          Area: (b) => b.area,
                          Current: (b) => fmt(b.fill),
                          "24 h": (b) => <Forecast bin={b} h={24} />,
                          "48 h": (b) => <Forecast bin={b} h={48} />,
                          "Peak risk": (b) => <Risk value={b.risk} />,
                        }}
                      />
                    </Card>
                  )}
                </>
              ) : (
                <EmptyState>
                  No matching active bins or scenario data.
                </EmptyState>
              )}
            </>
          );
        }}
      </Load>
      {!worker && <Metrics />}
    </div>
  );
}
