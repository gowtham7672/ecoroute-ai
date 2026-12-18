import { useState } from "react";
import {
  Leaf,
  ScanLine,
  MapPinned,
  CopyCheck,
  ChartSpline,
  Flame,
  Route,
  ListOrdered,
  Recycle,
  ChartColumn,
  Users,
  Truck,
  Landmark,
  Menu,
  X,
  ArrowRight,
  ArrowDown,
  Activity,
} from "lucide-react";
import City from "../components/common/City";
import { Button, Card, Badge } from "../components/ui";
const features = [
  [
    ScanLine,
    "Waste recognition",
    "YOLO detects bottles and cups in photos. Material classification is still planned.",
  ],
  [
    MapPinned,
    "Dumping detection",
    "Flag suspected illegal dumping for municipal review.",
  ],
  [
    CopyCheck,
    "Duplicate reports",
    "Compare images, locations and times to group related complaints.",
  ],
  [
    ChartSpline,
    "Overflow prediction",
    "Forecast fill 24 and 48 hours ahead with a model trained on simulated data.",
  ],
  [
    Flame,
    "Hotspot analysis",
    "Map recurring waste patterns and compare recent activity.",
  ],
  [
    Route,
    "Route optimization",
    "Plan efficient collection routes with Google OR-Tools.",
  ],
  [
    ListOrdered,
    "Priority scoring",
    "Rank complaints and explain what drives each score.",
  ],
  [
    Recycle,
    "Recycling marketplace",
    "Schedule municipal pickups and track verified recycled weight.",
  ],
  [
    ChartColumn,
    "Municipal analytics",
    "Review collection trends and service performance.",
  ],
];
const roles = [
  [
    Users,
    "Citizens",
    "Report waste with a photo and location, then follow the cleanup.",
  ],
  [
    Truck,
    "Workers",
    "Review assigned stops, check pickup locations and record completed work.",
  ],
  [
    Landmark,
    "Administrators",
    "Verify citizen reports, dispatch teams and monitor service quality.",
  ],
];
function Cards({ items }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {items.map(([Icon, title, copy]) => (
        <Card key={title}>
          <span className="tile">
            <Icon />
          </span>
          <h3>{title}</h3>
          <p>{copy}</p>
        </Card>
      ))}
    </div>
  );
}
export function Brand() {
  return (
    <a href="/" className="brand">
      <span className="tile">
        <Leaf size={25} />
      </span>
      EcoRoute <span>AI</span>
    </a>
  );
}
export default function Home() {
  const [open, set] = useState(false);
  return (
    <>
      <header className="bg-white border-b border-line relative z-10">
        <div className="wrap flex justify-between items-center h-19">
          <Brand />
          <nav className={open ? "expanded" : ""} onClick={() => set(false)}>
            <a href="#overview">Overview</a>
            <a href="#features">Features</a>
            <a href="#roles">Roles</a>
            <a href="#process">How it works</a>
          </nav>
          {import.meta.env.DEV && (
            <a
              className="status"
              aria-label="System status"
              href="/system-status"
            >
              <Activity size={17} /> System status
            </a>
          )}
          <a className="textlink" href="/login">
            Log in
          </a>
          <button
            className="md:hidden"
            aria-expanded={open}
            aria-label="Navigation"
            onClick={() => set(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <section id="overview" className="bg-white border-b border-line">
          <div className="wrap grid md:grid-cols-2 items-center py-12 lg:py-16">
            <div>
              <Badge>
                <Leaf size={16} /> Municipal intelligence platform
              </Badge>
              <h1>
                Smarter waste.
                <br />
                <span>Cleaner cities.</span>
              </h1>
              <p className="lead">
                EcoRoute AI is being built to connect citizen reports,
                AI-assisted waste analysis and smarter collection routes in one
                municipal platform.
              </p>
              <div className="flex flex-wrap gap-4 mt-8">
                <Button href="/register">
                  Get Started <ArrowRight size={18} />
                </Button>
                <a className="status" href="#features">
                  Learn More <ArrowDown size={17} />
                </a>
              </div>
            </div>
            <div className="mt-6 md:mt-0">
              <City />
            </div>
          </div>
        </section>
        <section id="features" className="wrap py-16">
          <small>Platform roadmap</small>
          <h2>Current and planned capabilities</h2>
          <p className="mb-8">
            Photo detection, dumping review, duplicate checks, bin forecasts,
            hotspots, priority scoring, route optimization and recycling pickups
            are available today. Municipal analytics is planned.
          </p>
          <Cards items={features} />
        </section>
        <section id="roles" className="bg-white">
          <div className="wrap py-16">
            <small>Service roles</small>
            <h2 className="mb-8">One platform for three teams</h2>
            <Cards items={roles} />
          </div>
        </section>
        <section id="process" className="wrap py-16">
          <small>Collection workflow</small>
          <h2>How it works</h2>
          <ol className="grid md:grid-cols-3 gap-8 mt-6">
            {[
              "A citizen submits a photo and marks the location.",
              "An administrator reviews the report and assigns a collection team.",
              "A worker completes the pickup and updates the report.",
            ].map((text, i) => (
              <li key={text}>
                <Badge>Step {i + 1}</Badge>
                <p className="mt-3">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="bg-primary text-white py-14">
          <div className="wrap">
            <h2>Keep useful materials in circulation</h2>
            <p className="text-emerald-50 max-w-xl mb-6">
              Separating wet and dry waste helps keep recyclables clean. Our
              planned route tools aim to reduce unnecessary trips. Create a
              citizen account to explore the bin map today.
            </p>
            <a className="status bg-white w-fit" href="/register">
              Create an account
            </a>
          </div>
        </section>
      </main>
      <footer className="bg-white border-t border-line">
        <div className="wrap flex items-center gap-6 justify-between flex-wrap py-8">
          <Brand />
          <p>Phase 10 · Municipal services</p>
          <a href="#overview">Back to top ↑</a>
        </div>
      </footer>
    </>
  );
}
