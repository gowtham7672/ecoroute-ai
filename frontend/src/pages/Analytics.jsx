import { useState } from "react";
import { Printer, Download, RefreshCw } from "lucide-react";
import {
  Card,
  Button,
  Input,
  Select,
  Badge,
  StatCard,
  EmptyState,
  ErrorState,
} from "../components/ui";
import { Ward } from "../components/CollectionForms";
import {
  Metrics,
  Table,
  Plot,
  Trend,
  HotMap,
  value,
  title,
} from "../components/AnalyticsViews";
import { Load } from "../hooks/data";
import api from "../api/client";
import "./analytics.css";

const root = "/admin/analytics/";
const sections = {
  complaints: "Complaints",
  bins: "Bin monitoring",
  hotspots: "Hotspots",
  workers: "Collection performance",
  routes: "Route planning",
  recycling: "Recycling",
  wards: "Ward comparison",
};
function Filters({ apply }) {
  const [custom, set] = useState(false);
  return (
    <Card>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const params = new URLSearchParams(new FormData(e.currentTarget));
          if (custom) params.delete("days");
          if (!params.get("wardId")) params.delete("wardId");
          apply(params.toString());
        }}
      >
        <div className="panels">
          <Select
            label="Reporting window · UTC"
            name="days"
            defaultValue="30"
            onChange={(e) => set(e.target.value === "custom")}
          >
            {[7, 30, 90].map((n) => (
              <option value={n} key={n}>
                Last {n} days
              </option>
            ))}
            <option value="custom">Custom dates</option>
          </Select>
          <Ward filter />
          <Select name="mode" label="Data source">
            <option value="operational">Operational</option>
            <option value="demo">Demonstration</option>
          </Select>
          {custom &&
            ["from", "to"].map((k) => (
              <Input
                key={k}
                type="date"
                name={k}
                label={title(k)}
                max={new Date().toISOString().slice(0, 10)}
                required
              />
            ))}
        </div>
        <Button>Apply filters</Button>
      </form>
    </Card>
  );
}
function Export({ query, refresh }) {
  const [report, set] = useState("complaints"),
    [busy, wait] = useState(false),
    [error, warn] = useState(false);
  async function download() {
    wait(true);
    warn(false);
    try {
      const { data } = await api.get(
        root + "export?" + query + "&report=" + report,
        { responseType: "blob" },
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(data);
      a.download = "ecoroute-" + report + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      warn(true);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="no-print my-5 flex flex-wrap items-end gap-3">
      <Select
        label="Filtered report"
        value={report}
        onChange={(e) => set(e.target.value)}
      >
        {Object.entries(sections).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      <Button loading={busy} onClick={download}>
        <Download size={17} />
        Export CSV
      </Button>
      <Button className="status" onClick={refresh}>
        <RefreshCw size={17} />
        Refresh
      </Button>
      <Button className="status" onClick={() => window.print()}>
        <Printer size={17} />
        Print
      </Button>
      {error && (
        <ErrorState>Report download failed. Refresh and try again.</ErrorState>
      )}
    </div>
  );
}
function TableCard({ name, rows }) {
  return (
    <Card>
      <h3>{name}</h3>
      <Table name={name} rows={rows} />
    </Card>
  );
}
function Section({ id, description, children }) {
  return (
    <section id={id} className="stack scroll-mt-4">
      <div>
        <h2>{sections[id]}</h2>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}
function Report({ data, query, refresh }) {
  const {
    meta: m,
    complaints: c,
    bins: b,
    workers: w,
    routes: r,
    recycling: y,
    hotspots: h,
    wards,
  } = data;
  const k = c.summary;
  const cards = [
    ["Independent complaints", k.total],
    ["Pending complaints", k.pending],
    ["Resolved complaints", k.resolved],
    ["Resolution rate", k.resolutionPct, "%"],
    ["Mean resolution", k.meanHours, " h"],
    ["Active tasks", w.summary.activeTasks, "", true],
    ["Completed tasks", w.summary.completed],
    ["Active bins", b.summary.activeBins, "", true],
    ["High or critical bins", b.summary.highOrCritical, "", true],
    ["Active hotspots", h.summary.activeHotspots, "", false, "Latest analysis"],
    ["High or critical reports", k.highOrCritical, "", true],
    ["Available workers", w.summary.availableWorkers, "", true],
    ["Active vehicles", r.summary.activeVehicles, "", true],
    ["Completed routes", r.summary.completedRoutes],
    ["Verified recycling", y.summary.verifiedKg, " kg"],
  ];
  return (
    <>
      <Card>
        <Badge>
          {m.mode === "demo"
            ? "DEMONSTRATION · Includes simulation"
            : "OPERATIONAL"}
        </Badge>
        <h2>
          {m.ward} · {m.from} – {m.to}
        </h2>
        <p>
          Updated {value(m.generatedAt)} · Stored records only. AI results
          reflect the last saved analysis. Reports, workers and recycling in
          demo wards appear under Demonstration. Bins and fleet records use
          their own mode.
        </p>
        <p>
          Period metrics use creation dates and current outcomes. Snapshots
          ignore dates. Event charts use the dates events occurred.
        </p>
        <Export query={query} refresh={refresh} />
        <nav
          className="flex flex-wrap gap-4 no-print"
          aria-label="Analytics sections"
        >
          {Object.entries(sections).map(([id, name]) => (
            <a className="textlink" key={id} href={"#" + id}>
              {name}
            </a>
          ))}
        </nav>
      </Card>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map(([label, v, unit = "", current, tag]) => (
          <StatCard
            key={label}
            title={label}
            value={v == null ? "Unavailable" : v + unit}
          >
            {tag ?? (current ? "Current snapshot" : "Selected period")}
          </StatCard>
        ))}
      </div>
      <Section
        id="complaints"
        description="Confirmed duplicate reports are removed from incident counts. Resolution rate includes rejected primary reports in the denominator."
      >
        <Card>
          <Metrics data={k} />
          {!k.analyzedPhotos && (
            <p>No completed AI photo analyses in this selection.</p>
          )}
          <p>
            Suspected and administrator-confirmed cases can overlap. Bottle and
            cup detections count objects only. Materials require separate human
            verification.
          </p>
        </Card>
        <div className="panels">
          <Trend
            name="Reports and resolutions"
            data={c}
            series={["reports", "resolutions"]}
          />
          <Plot
            name="Complaint status"
            rows={c.statuses}
            x="status"
            series={["reports"]}
            kind="pie"
          />
        </div>
        <div className="panels">
          <Plot
            name="Verified waste categories"
            rows={c.materials}
            x="material"
            series={["reports"]}
          />
          <Plot
            name="Pending age today"
            rows={c.age}
            x="age"
            series={["pending"]}
          />
        </div>
        <div className="panels">
          <TableCard name="Detected objects" rows={c.objects} />
          <TableCard name="Duplicate reviews by pair" rows={c.reviews} />
          <TableCard name="Complaints by ward" rows={c.wards} />
        </div>
        <div className="panels">
          <Plot
            name="Current unresolved priorities"
            rows={c.priorities}
            x="priority"
            series={["reports"]}
          />
          <TableCard
            name="Missing factors in current scores"
            rows={c.missingFactors}
          />
        </div>
      </Section>
      <Section
        id="bins"
        description="Active inventory and latest readings are snapshots. Forecast risk uses the higher eligible horizon. The Random Forest was trained on simulated history."
      >
        <Card>
          <Metrics data={b.summary} />
          {b.summary.withoutForecast === b.summary.activeBins && (
            <p>
              No eligible forecasts in this selection. Risk counts cover
              forecasted bins only.
            </p>
          )}
          <p>
            {m.mode === "demo"
              ? "Simulated readings and scenario forecasts. Target dates may be historical."
              : "Manual readings and collection resets. Expired forecasts are excluded."}
          </p>
        </Card>
        <div className="panels">
          <Plot
            name="Recorded fill bands (%)"
            rows={b.fill}
            x="band"
            series={["bins"]}
          />
          <Plot
            name="Forecast risk"
            rows={b.risks}
            x="risk"
            series={["bins"]}
          />
        </div>
        <TableCard
          name="Latest recorded fill and forecasts at 24 and 48 hours"
          rows={b.readings}
        />
        <TableCard name="Overflow risk by ward" rows={b.wards} />
        <div className="panels">
          <Plot
            name="Daily recorded fill (%)"
            rows={b.history}
            x="day"
            series={["meanFillPct"]}
            kind="line"
          />
          <Plot
            name="Bin collection events"
            rows={b.history}
            x="day"
            series={["collections"]}
          />
        </div>
      </Section>
      <Section
        id="hotspots"
        description="Historical DBSCAN patterns from the latest matching analysis generated in the period. Circles indicate measured extent."
      >
        {h.analysis.length ? (
          <Card>
            <Metrics data={h.summary} />
            <Metrics data={h.analysis[0]} />
            <HotMap clusters={h.clusters} />
            <Table name="Hotspot risk and frequency" rows={h.clusters} />
          </Card>
        ) : (
          <EmptyState>
            No eligible analysis for this exact ward scope and period.
          </EmptyState>
        )}
      </Section>
      <Section
        id="workers"
        description="Current staffing and active tasks are snapshots. Assignments and outcomes use tasks created in the selected period. Trends use completion dates."
      >
        <Card>
          <Metrics data={w.summary} />
          <Table name="Tasks per worker" rows={w.performance} />
        </Card>
        <div className="panels">
          <Trend
            name="Completed collections"
            data={w}
            series={["collections"]}
          />
          <TableCard name="Collections by ward" rows={w.wards} />
        </div>
      </Section>
      <Section
        id="routes"
        description="Generated plans include drafts and replans. Distances and fleet minutes are planned estimates. Ward comparisons include single-ward plans only."
      >
        <Card>
          <Metrics data={r.summary} />
          <p>
            Haversine measures straight lines. The comparison uses only plans
            with matching served stops. Reductions use summed baseline and
            optimized metres.
          </p>
        </Card>
        <div className="panels">
          <Plot
            name="Comparable plan distances (km)"
            rows={r.distances.filter((d) => d.comparable)}
            x="source"
            series={["baselineKm", "comparableKm"]}
          />
          <Plot
            name="Vehicle capacity per plan (%)"
            rows={r.vehicles.map((v) => ({
              ...v,
              label: v.plan + " / " + v.vehicleId,
            }))}
            x="label"
            series={["utilizationPct"]}
          />
        </div>
        <TableCard name="Planned distance by source" rows={r.distances} />
        <div className="panels">
          <TableCard name="Plan status" rows={r.statuses} />
          <TableCard name="Unassigned stops" rows={r.unassigned} />
        </div>
      </Section>
      <Section
        id="recycling"
        description="Only completed, verified pickups contribute kilograms. Monthly activity follows the verification date."
      >
        <Card>
          <Metrics data={y.summary} />
        </Card>
        <div className="panels">
          <Plot
            name="Verified material weight (kg)"
            rows={y.materials}
            x="material"
            series={["verifiedKg"]}
          />
          <Plot
            name="Monthly verified weight (kg)"
            rows={y.monthly}
            x="month"
            series={["verifiedKg"]}
            kind="line"
          />
        </div>
        <TableCard name="Recycling by ward" rows={y.wards} />
      </Section>
      <Section
        id="wards"
        description="Period outcomes alongside current active bins and forecast risk."
      >
        <TableCard name="Ward performance" rows={wards.comparison} />
      </Section>
    </>
  );
}
export default function Analytics() {
  const [query, set] = useState("days=30&mode=operational"),
    [version, reload] = useState(0);
  const refresh = () => reload((n) => n + 1);
  return (
    <div className="analytics stack grid-cols-1 [overflow-wrap:anywhere]">
      <div className="no-print">
        <Filters
          apply={(q) => {
            set(q);
            refresh();
          }}
        />
      </div>
      <Load key={version} url={root + "overview?" + query}>
        {(data) => <Report data={data} query={query} refresh={refresh} />}
      </Load>
    </div>
  );
}
