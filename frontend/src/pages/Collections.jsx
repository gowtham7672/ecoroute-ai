import { Analysis } from "../components/WasteDetectionViewer";
import { Activity } from "../components/Activity";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Card,
  Input,
  Textarea,
  FilterBar,
  Button,
  Badge,
  EmptyState,
  Pagination,
  DataTable,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { Load } from "../hooks/data";
import {
  Action,
  Choice,
  Assign,
  Photo,
  Location,
  Ward,
  priority,
  accept,
} from "../components/CollectionForms";
const date = (value) => new Date(value).toLocaleString();
const status = (value) => value.replaceAll("_", " ");
const tag = (r) => (
  <Badge>
    {r.linkedStatus
      ? "Linked collection · " + status(r.linkedStatus)
      : status(r.status)}
  </Badge>
);
const label = (r) => (
  <>
    {r.title} {!!r.isDemo && <Badge>Demo bin</Badge>}
    <p className="text-xs">{r.number}</p>
  </>
);
const proof = (r, stage) => (
  <figure key={stage}>
    <figcaption className="font-semibold my-2 capitalize">{stage}</figcaption>
    {r[stage + "Id"] ? (
      <Photo
        alt={stage + " collection"}
        src={"/tasks/" + (r.taskId ?? r.id) + "/evidence/" + r[stage + "Id"]}
      />
    ) : (
      <p>Awaiting photo</p>
    )}
  </figure>
);
function Evidence({ row }) {
  return (
    <div className="panels">
      {["before", "after"].map((stage) => proof(row, stage))}
    </div>
  );
}
function Review({ row, done }) {
  const url = "/admin/complaints/" + row.id + "/";
  return (
    <Card>
      <div className="stack">
        <h2>Review report</h2>
        <Action
          url={url + "priority"}
          label="Save manual priority"
          done={done}
          confirm
        >
          <Choice
            items={priority}
            defaultValue={row.priority ?? "MEDIUM"}
            label="Manual priority"
            name="priority"
          />
          <Textarea
            name="reason"
            label="Reason for manual priority"
            required
            maxLength={500}
          />
        </Action>
        {row.status === "OPEN" ? (
          <>
            <Action
              url={url + "verify"}
              label="Verify complaint"
              done={done}
              confirm
            />
            <Action
              url={url + "reject"}
              label="Reject complaint"
              done={done}
              confirm
            >
              <Textarea
                required
                maxLength={500}
                name="reason"
                label="Rejection reason shown to citizen"
              />
            </Action>
          </>
        ) : (
          <Assign row={row} done={done} />
        )}
      </div>
    </Card>
  );
}
function Work({ row, done }) {
  const url = "/worker/tasks/" + row.id + "/";
  const stage = !row.beforeId ? "BEFORE" : !row.afterId ? "AFTER" : null;
  return (
    <Card>
      <h2>Collection</h2>
      {row.status === "ASSIGNED" ? (
        <Action
          url={url + "start"}
          label="Start Collection"
          done={done}
          confirm
        />
      ) : stage ? (
        <Action
          url={url + "evidence"}
          method="post"
          label={"Upload " + stage.toLowerCase() + " photo"}
          prepare={(f) => f}
          done={done}
          confirm
        >
          <input type="hidden" name="evidenceType" value={stage} />
          <Input
            type="file"
            name="image"
            accept={accept}
            required
            label={stage + " · JPEG, PNG or WebP up to 5 MB"}
          />
        </Action>
      ) : (
        <Action
          url={url + "complete"}
          label="Complete Task"
          done={done}
          confirm
        >
          <Input
            required
            type="number"
            name="collectedWasteKg"
            label="Collected waste (kg)"
            step=".001"
            min=".001"
            max="999999999.999"
          />
          <Textarea
            label="Collection notes (optional)"
            name="notes"
            maxLength={2000}
          />
        </Action>
      )}
    </Card>
  );
}
function Details({ url, task, role }) {
  const [version, set] = useState(0);
  const done = () => set((v) => v + 1);
  return (
    <Load url={url} key={version}>
      {(r) => (
        <div className="grid xl:grid-cols-[3fr_2fr] items-start gap-5">
          <div className="stack">
            <Card>
              {tag(r)}
              {!task && r.duplicateStatus && (
                <p>
                  Duplicate review · <Badge>{r.duplicateStatus}</Badge>{" "}
                  {role === "admin" && (
                    <Link
                      className="textlink"
                      to={"/admin/duplicates?status=" + r.duplicateStatus}
                    >
                      Review matches
                    </Link>
                  )}
                </p>
              )}
              {!task &&
                role === "admin" &&
                r.duplicateCheck !== "COMPLETED" && (
                  <Action
                    method="post"
                    url={"/admin/duplicates/retry/" + r.id}
                    label="Retry duplicate check"
                    done={done}
                  />
                )}
              <h2>{label(r)}</h2>
              <p>{r.description}</p>
              <p>
                {r.address} · {r.ward}
              </p>
              <p>
                {task ? "Scheduled" : "Submitted"} ·{" "}
                {date(r.scheduledAt ?? r.createdAt)}
              </p>
              {r.reference && <p>Target · {r.reference}</p>}
              {r.worker && <p>Assigned to {r.worker}</p>}
              {r.priority && <p>Priority · {r.priority}</p>}
              {r.verifiedAt && <p>Verified · {date(r.verifiedAt)}</p>}
              {r.rejectionReason && <p>Rejected · {r.rejectionReason}</p>}
              {r.collection && (
                <p>Collection scheduled · {date(r.collection.scheduledAt)}</p>
              )}
              {r.taskId && role === "admin" && (
                <Link className="textlink" to={"/admin/tasks/" + r.taskId}>
                  View assigned task
                </Link>
              )}
              {!task ? (
                <Analysis id={r.id} admin={role === "admin"} />
              ) : (
                r.images?.length > 0 && (
                  <div className="panels mt-4">
                    {r.images.map((i) => (
                      <Photo
                        key={i.id}
                        alt="Reported waste"
                        src={
                          "/complaints/" +
                          (r.complaintId ?? r.id) +
                          "/images/" +
                          i.id
                        }
                      />
                    ))}
                  </div>
                )
              )}
            </Card>
            {(task || r.collection?.completedAt) && (
              <Card>
                <h2>Collection evidence</h2>
                <Evidence
                  row={task ? r : { ...r.collection, taskId: r.taskId }}
                />
                {(r.completedAt || r.collection?.completedAt) && (
                  <p>
                    Completed {date(r.completedAt ?? r.collection.completedAt)}{" "}
                    ·{" "}
                    {Number(
                      r.collectedWasteKg ?? r.collection.collectedWasteKg,
                    )}{" "}
                    kg
                  </p>
                )}
                <p>{r.notes}</p>
              </Card>
            )}
            <Location row={r} />
          </div>
          <div className="stack">
            {role === "admin" &&
              !task &&
              !r.linkedStatus &&
              ["OPEN", "VERIFIED"].includes(r.status) && (
                <Review row={r} done={done} />
              )}
            {role === "worker" &&
              ["ASSIGNED", "IN_PROGRESS"].includes(r.status) && (
                <Work row={r} done={done} />
              )}
            <Card>
              <h2>Status timeline</h2>
              <ol>
                {r.history.map((item, i) => (
                  <li key={i} className="border-l-2 border-accent py-2 pl-4">
                    {tag(item)}
                    <p>{date(item.createdAt)}</p>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </Load>
  );
}
function AssignmentForm({ done }) {
  const [bin, set] = useState(false),
    [key, choose] = useState(""),
    [page, turn] = useState(1);
  return (
    <div className="stack">
      <Choice
        label="Target type"
        items={["Verified complaint", "Active bin"]}
        onChange={(e) => {
          set(e.target.value === "Active bin");
          choose("");
          turn(1);
        }}
      />
      <Load
        url={
          bin
            ? "/bins"
            : "/admin/complaints?status=VERIFIED&limit=20&page=" + page
        }
      >
        {(rows) => {
          const targets = bin
            ? rows.filter(
                (r) => !r.isDemo && r.status === "ACTIVE" && !r.activeTask,
              )
            : rows.filter((r) => !r.linkedStatus);
          const selected = targets.find((r) => String(r.id) === key);
          return (
            <>
              <ChoiceTarget
                targets={targets}
                bin={bin}
                value={key}
                onChange={choose}
              />
              {!bin && (page > 1 || rows.length === 20) && (
                <Pagination
                  page={page}
                  more={rows.length === 20}
                  setPage={(p) => {
                    turn(p);
                    choose("");
                  }}
                />
              )}
              {selected && (
                <Assign key={key} row={selected} bin={bin} done={done} />
              )}
            </>
          );
        }}
      </Load>
    </div>
  );
}
function ChoiceTarget({ targets, bin, value, onChange }) {
  return (
    <Input
      as="select"
      label="Collection target"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">
        {targets.length ? "Choose a target" : "No eligible targets"}
      </option>
      {targets.map((r) => (
        <option key={r.id} value={r.id}>
          {bin ? r.code : r.number} · {r.title ?? r.name} · {r.ward}
          {!!r.isDemo ? " · Demo" : ""}
        </option>
      ))}
    </Input>
  );
}
export default function Collections({ task = false, mode }) {
  const role = useAuth().user.role.toLowerCase(),
    admin = role === "admin";
  const { id } = useParams();
  const [version, reload] = useState(0);
  const [page, set] = useState(1),
    [filters, filter] = useState("");
  const path = "/" + role + (task ? "/tasks" : "/complaints");
  const url = role === "citizen" ? "/complaints" : path;
  if (id) return <Details role={role} task={task} url={url + "/" + id} />;
  const states = task
    ? ["ASSIGNED", "IN_PROGRESS", "COMPLETED"]
    : ["OPEN", "VERIFIED", "REJECTED", "ASSIGNED", "IN_PROGRESS", "RESOLVED"];
  const link = (r) => (
    <Link className="textlink" to={path + "/" + r.id}>
      View details
    </Link>
  );
  const thumbnail = (r) =>
    r.thumbnailId && (
      <Photo
        small
        alt="Reported waste"
        src={"/complaints/" + r.id + "/images/" + r.thumbnailId}
      />
    );
  const query =
    (role === "citizen" ? "/complaints/my" : path) +
    "?limit=8&page=" +
    page +
    "&" +
    (mode === "history"
      ? "status=COMPLETED&"
      : mode === "evidence"
        ? "evidence=true&"
        : "") +
    filters;
  return (
    <div className="stack">
      {admin && !task && <Activity countsOnly />}
      {admin && task && (
        <Card>
          <h2>Assign a collection</h2>
          <p>
            Choose a verified complaint or an active bin to select a worker and
            schedule collection.
          </p>
          <AssignmentForm key={version} done={() => reload(version + 1)} />
          <div className="flex flex-wrap gap-5 mt-3">
            <Link className="textlink" to="/admin/complaints">
              Review complaints
            </Link>
            <Link className="textlink" to="/admin/bins">
              Assign from bins
            </Link>
          </div>
        </Card>
      )}
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            set(1);
            filter(
              new URLSearchParams(
                [...new FormData(e.currentTarget)].filter(([, v]) => v),
              ).toString(),
            );
          }}
        >
          <FilterBar>
            <Input
              name="search"
              label={task ? "Task or target" : "Complaint number or title"}
              type="search"
              maxLength={120}
            />
            {mode !== "history" && (
              <Choice
                name="status"
                label="Status"
                blank="All statuses"
                items={states}
              />
            )}
            <Choice
              name="priority"
              label="Priority"
              blank="All priorities"
              items={priority}
            />
            {admin && <Ward filter />}
            <Input label="Date (UTC)" type="date" name="date" />
            <Input as="select" name="sort" label="Order">
              <option value="desc">Newest first</option>
              <option value="asc">Oldest first</option>
            </Input>
            <Button>Apply filters</Button>
          </FilterBar>
        </form>
        <Load key={version} url={query}>
          {(rows) => (
            <>
              {!rows.length ? (
                <EmptyState>No matching records on this page.</EmptyState>
              ) : admin ? (
                <DataTable
                  rows={rows}
                  columns={{
                    ...(task
                      ? { Target: (r) => r.reference, Worker: (r) => r.worker }
                      : { Photo: thumbnail }),
                    Record: label,
                    Ward: (r) => r.ward,
                    Priority: (r) => r.priority ?? "Unset",
                    Status: tag,
                    [task ? "Scheduled" : "Submitted"]: (r) =>
                      date(r.scheduledAt ?? r.createdAt),
                    Actions: link,
                  }}
                />
              ) : (
                <div className="panels">
                  {rows.map((r) => (
                    <article
                      key={r.id}
                      className="rounded-xl border border-line p-4 grid content-start gap-2"
                    >
                      <div>{tag(r)}</div>
                      {thumbnail(r)}
                      <h3>{label(r)}</h3>
                      <p>
                        {r.address ?? r.reference} · {r.ward}
                      </p>
                      <p>
                        {date(r.scheduledAt ?? r.createdAt)} ·{" "}
                        {r.priority ?? "Priority unset"}
                      </p>
                      {r.completedAt && (
                        <p>
                          Completed {date(r.completedAt)} ·{" "}
                          {Number(r.collectedWasteKg)} kg
                        </p>
                      )}
                      {mode === "evidence" && <Evidence row={r} />}
                      {link(r)}
                    </article>
                  ))}
                </div>
              )}
              <Pagination page={page} setPage={set} more={rows.length === 8} />
            </>
          )}
        </Load>
      </Card>
    </div>
  );
}
