import { Activity } from "../components/Activity";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarClock,
  MapPin,
  Plus,
  Recycle,
  Users,
  Truck,
  Trash2,
  ClipboardList,
} from "lucide-react";
import { Card, Badge, StatCard } from "../components/ui";
import { Load } from "../hooks/data";
import { useAuth } from "../context/AuthContext";
export const plans = {
  routes: [
    [
      "Collection route map",
      9,
      "View optimized stops and directions for each collection run.",
    ],
  ],
  "ai-insights": [
    [
      "YOLO waste detection",
      5,
      "Identify and classify waste in report photos.",
    ],
    ["Suspected dumping", 6, "Flag potential dumping for human review."],
    ["Duplicate complaints", 6, "Compare nearby reports by photo and time."],
    [
      "Virtual bin overflow",
      7,
      "Forecast fill levels using clearly labeled simulation data.",
    ],
    ["Explainable priority", 8, "Show factors behind each complaint score."],
  ],
  hotspots: [
    [
      "Waste hotspots",
      8,
      "Locate recurring waste problems and emerging patterns.",
    ],
  ],
  analytics: [
    [
      "Municipal analytics",
      11,
      "Compare service performance and collection trends across wards.",
    ],
  ],
  settings: [
    [
      "Municipal settings",
      12,
      "Organization-wide configuration is unavailable. Use My profile for personal settings.",
    ],
  ],
};
export function FeatureStatus({ title, phase, copy }) {
  return (
    <Card>
      <Badge>
        <CalendarClock size={15} /> Planned · Phase {phase}
      </Badge>
      <h3>{title}</h3>
      <p>{copy}</p>
    </Card>
  );
}
export function Planned({ slug }) {
  return (
    <div className="panels">
      {plans[slug].map(([title, phase, copy]) => (
        <FeatureStatus key={title} {...{ title, phase, copy }} />
      ))}
    </div>
  );
}
function Shortcuts({ items }) {
  return (
    <div className="panels">
      {items.map(([path, Icon, title]) => (
        <Link
          key={path}
          className="flex gap-3 items-center p-4 rounded-xl border border-line bg-white hover:border-accent text-primary font-semibold shadow-sm"
          to={"../" + path}
        >
          <span className="tile">
            <Icon />
          </span>
          {title}
          <ArrowUpRight className="ml-auto" size={17} />
        </Link>
      ))}
    </div>
  );
}
function Admin() {
  return (
    <div className="stack">
      <Load url="/admin/dashboard/summary">
        {(data) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Object.entries({
                users: "Registered users",
                citizens: "Citizens",
                workers: "Workers",
                activeWorkers: "Active worker accounts",
              }).map(([key, title]) => (
                <StatCard key={key} title={title} value={data[key]} />
              ))}
            </div>
            <h2>Municipal infrastructure</h2>
            <div className="panels">
              {["Bins", "Vehicles"].map((name) => (
                <StatCard
                  key={name}
                  title={name}
                  value={data[name.toLowerCase()]}
                >
                  <Badge>
                    {data["demo" + name]} demonstration records included
                  </Badge>
                </StatCard>
              ))}
            </div>
          </>
        )}
      </Load>
      <h2>Manage services</h2>
      <Shortcuts
        items={[
          ["users", Users, "Users"],
          ["workers", ClipboardList, "Workers"],
          ["bins", Trash2, "Bins"],
          ["vehicles", Truck, "Vehicles"],
        ]}
      />
      <Activity />
      <Shortcuts
        items={[
          ["hotspots", MapPin, "Waste hotspots"],
          ["recycling", Recycle, "Recycling management"],
          ["priorities", ClipboardList, "Intelligent priority"],
        ]}
      />
    </div>
  );
}
export default function Overview() {
  const { user } = useAuth();
  if (user.role === "ADMIN") return <Admin />;
  if (user.role === "WORKER")
    return (
      <div className="stack">
        <Load url="/worker/assignment">
          {(r) => (
            <Card>
              <small>Worker assignment</small>
              <h2>{r?.ward ?? "No ward assigned"}</h2>
              {r && (
                <p>
                  {r.employeeCode} · {r.availability}{" "}
                  {!!r.isDemo && " · Demonstration ward"}
                </p>
              )}
            </Card>
          )}
        </Load>
        <Activity />
        <Link className="textlink" to="/worker/recycling">
          My recycling pickups
        </Link>
        <Link className="textlink" to="/worker/routes">
          My collection route
        </Link>
      </div>
    );
  return (
    <div className="stack">
      <Shortcuts
        items={[
          ["report-waste", Plus, "Report waste"],
          ["nearby-bins", MapPin, "Nearby bins"],
          ["recycling", Recycle, "Recycling marketplace"],
        ]}
      />
      <h2>My complaints</h2>
      <Activity />
      <section className="rounded-2xl bg-primary p-6 text-white">
        <Recycle />
        <h2>Help your community recycle</h2>Keep paper and cardboard dry.
        Separate food scraps and check the waste type before using a collection
        point.
      </section>
    </div>
  );
}
