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
  "report-waste": [
    [
      "Report waste",
      4,
      "Add a photo, mark the location and describe the waste.",
    ],
  ],
  complaints: [
    ["Complaint tracking", 4, "Follow review, assignment and cleanup updates."],
  ],
  tasks: [
    [
      "Assigned tasks",
      4,
      "Review pickup addresses, instructions and scheduled times.",
    ],
    ["Task status", 4, "Track work from assignment to completion."],
  ],
  routes: [
    [
      "Collection route map",
      9,
      "View optimized stops and directions for each collection run.",
    ],
  ],
  history: [
    ["Collection history", 4, "Review completed tasks by date and location."],
  ],
  evidence: [
    ["Before collection", 4, "Record the site before pickup."],
    ["After collection", 4, "Document the cleared site for review."],
  ],
  recycling: [
    [
      "Recycling marketplace",
      10,
      "List reusable materials and coordinate pickups.",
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
      <div className="panels">
        <FeatureStatus
          title="Complaint overview"
          phase={4}
          copy="Review incoming reports and cleanup progress."
        />
        <FeatureStatus
          title="AI insights"
          phase="5–8"
          copy="Waste recognition, dumping review and priority explanations are planned."
        />
      </div>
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
        <div className="panels">
          {[
            "Assigned tasks",
            "Today’s collection schedule",
            "Recent activity",
          ].map((title) => (
            <FeatureStatus
              key={title}
              title={title}
              phase={4}
              copy="Collection records will appear when task operations launch."
            />
          ))}
        </div>
        <Planned slug="routes" />
      </div>
    );
  return (
    <div className="stack">
      <Shortcuts
        items={[
          ["report-waste", Plus, "Report waste · Phase 4"],
          ["nearby-bins", MapPin, "Nearby bins"],
          ["recycling", Recycle, "Recycling · Phase 10"],
        ]}
      />
      <h2>My complaints</h2>
      <div className="panels">
        {["Open reports", "Resolved reports", "Recent activity"].map(
          (title) => (
            <FeatureStatus
              key={title}
              title={title}
              phase={4}
              copy="Tracking starts when reporting opens."
            />
          ),
        )}
      </div>
      <section className="rounded-2xl bg-primary p-6 text-white">
        <Recycle />
        <h2>Help your community recycle</h2>Keep paper and cardboard dry.
        Separate food scraps and check the waste type before using a collection
        point.
      </section>
    </div>
  );
}
