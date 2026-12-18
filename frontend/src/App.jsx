import { lazy, Suspense } from "react";
import { Routes, Route, Link, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  User,
  MapPin,
  Recycle,
  ClipboardList,
  Camera,
  History,
  Map,
  Users,
  Truck,
  Trash2,
  Settings,
  ChartColumn,
  ScanLine,
  CopyCheck,
  Gauge,
  Flame,
  ListOrdered,
  Plus,
  HardHat,
} from "lucide-react";
import Home from "./pages/Home";
import Status from "./pages/Status";
import { AuthPage, Profile } from "./pages/Account";
import Directory from "./pages/Directory";
import Overview, { Planned } from "./pages/Overview";
import DashboardLayout from "./layouts/Dashboard";
import ProtectedRoute from "./routes/ProtectedRoute";
import { PageHeader, Spinner } from "./components/ui";
const Insights = lazy(() =>
  import("./components/WasteDetectionViewer").then((m) => ({
    default: m.Insights,
  })),
);
const Planning = lazy(() => import("./pages/Planning"));
const Hotspots = lazy(() => import("./pages/Hotspots"));
const Priorities = lazy(() => import("./pages/Priorities"));
const Overflow = lazy(() => import("./pages/Overflow"));
const Duplicates = lazy(() => import("./pages/Duplicates"));
const Collections = lazy(() => import("./pages/Collections"));
const Report = lazy(() =>
  import("./components/CollectionForms").then((m) => ({ default: m.Report })),
);
const Inventory = lazy(() => import("./pages/Inventory"));
const complaints = ["Complaints", ClipboardList, <Collections />];
const Analytics = lazy(() => import("./pages/Analytics"));
const Recycling = lazy(() => import("./pages/Recycling"));
const roles = {
  CITIZEN: {
    "report-waste": ["Report waste", Plus, <Report />],
    complaints,
    "nearby-bins": ["Nearby bins", MapPin, <Inventory map />],
    recycling: ["Recycling marketplace", Recycle, <Recycling />],
  },
  WORKER: {
    recycling: ["My recycling pickups", Recycle, <Recycling />],
    readings: ["Bin readings", Gauge, <Overflow worker />],
    tasks: ["Tasks", ClipboardList, <Collections task />],
    routes: ["My collection route", Map, <Planning worker />],
    evidence: ["Evidence", Camera, <Collections task mode="evidence" />],
    history: ["History", History, <Collections task mode="history" />],
  },
  ADMIN: {
    overflow: ["Bin overflow prediction", Gauge, <Overflow />],
    tasks: ["Tasks", ClipboardList, <Collections task />],
    users: ["Users", Users, <Directory />],
    workers: ["Workers", HardHat, <Directory workers />],
    complaints,
    bins: ["Bins", Trash2, <Inventory />],
    vehicles: ["Vehicles", Truck, <Inventory vehicles />],
    routes: ["Route optimization", Map, <Planning />],
    "ai-insights": ["AI insights", ScanLine, <Insights />],
    duplicates: ["Duplicate complaints", CopyCheck, <Duplicates />],
    hotspots: ["Waste hotspots", Flame, <Hotspots />],
    priorities: ["Intelligent priority", ListOrdered, <Priorities />],
    recycling: ["Recycling management", Recycle, <Recycling />],
    analytics: ["Municipal analytics", ChartColumn, <Analytics />],
    settings: ["Settings", Settings],
  },
};
function Problem({ title }) {
  return (
    <main className="wrap py-16">
      <PageHeader title={title} />
      <Link className="textlink" to="/login">
        Go to login or your dashboard
      </Link>
    </main>
  );
}
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {import.meta.env.DEV && (
        <Route path="/system-status" element={<Status />} />
      )}
      {["login", "register"].map((mode) => (
        <Route
          key={mode}
          path={mode}
          element={<AuthPage key={mode} mode={mode} />}
        />
      ))}
      {Object.entries(roles).map(([role, items]) => {
        const pages = {
          dashboard: ["Dashboard", LayoutDashboard, <Overview />],
          ...items,
          profile: ["My profile", User, <Profile />],
        };
        return (
          <Route
            key={role}
            path={role.toLowerCase()}
            element={
              <ProtectedRoute roles={[role]}>
                <DashboardLayout pages={pages} />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate replace to="dashboard" />} />
            {Object.entries(pages).map(([slug, [, , element]]) => (
              <Route
                key={slug}
                path={
                  ["complaints", "tasks"].includes(slug) ? slug + "/:id?" : slug
                }
                element={
                  <Suspense key={slug} fallback={<Spinner />}>
                    {element ?? <Planned slug={slug} />}
                  </Suspense>
                }
              />
            ))}
          </Route>
        );
      })}
      <Route path="/403" element={<Problem title="403 · Access denied" />} />
      <Route path="*" element={<Problem title="404 · Page not found" />} />
    </Routes>
  );
}
