import { Link } from "react-router-dom";
import { Card, EmptyState, StatCard, Badge } from "./ui";
import { useAuth } from "../context/AuthContext";
import { Load } from "../hooks/data";
const date = (value) => new Date(value).toLocaleString();
const status = (value) => value.replaceAll("_", " ");
const tag = (r) => <Badge>{status(r.status)}</Badge>;
export function Activity({ countsOnly }) {
  const role = useAuth().user.role.toLowerCase();
  const worker = role === "worker",
    admin = role === "admin";
  const names = worker
    ? {
        total: "All assignments",
        pending: "Pending",
        inProgress: "In progress",
        completed: "Completed",
        kilograms: "Collected (kg)",
      }
    : {
        total: "Complaints",
        pending: "Pending verification",
        inProgress: "In progress",
        resolved: "Resolved",
        ...(admin ? { verified: "Verified", activeTasks: "Active tasks" } : {}),
      };
  return (
    <Load url="/operations/summary">
      {(data) => (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {Object.entries(names).map(([k, title]) => (
              <StatCard key={k} title={title} value={Number(data[k])} />
            ))}
          </div>
          {!!data.demoTasks && (
            <p>
              Includes {data.demoTasks} {admin ? "active " : ""}demo bin
              task(s). {worker && "Collected weight excludes demo bins."}
            </p>
          )}
          {!countsOnly && (
            <Card>
              <h2>
                {worker
                  ? "Today’s collections (UTC)"
                  : admin
                    ? "Recent municipal activity"
                    : "Recent complaint activity"}
              </h2>
              {!data.activity.length ? (
                <EmptyState>No records to display.</EmptyState>
              ) : (
                data.activity.map((r) => (
                  <Link
                    key={r.number}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3"
                    to={
                      "/" +
                      role +
                      "/" +
                      (r.kind ?? (worker ? "tasks" : "complaints")) +
                      "/" +
                      r.id
                    }
                  >
                    <span className="textlink text-sm">{r.number}</span>
                    {tag(r)}
                    {!!r.isDemo && <Badge>Demo bin</Badge>}
                    <p>{date(r.atTime)}</p>
                  </Link>
                ))
              )}
            </Card>
          )}
        </>
      )}
    </Load>
  );
}
