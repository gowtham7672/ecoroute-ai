import { useState } from "react";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BottleWine,
  Newspaper,
  Box,
  GlassWater,
  Wrench,
  Monitor,
  Shirt,
  Recycle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Load } from "../hooks/data";
import {
  Card,
  Button,
  Badge,
  Pagination,
  Input,
  Textarea,
  StatCard,
  EmptyState,
} from "../components/ui";
import {
  Action,
  Assign,
  Choice,
  Ward,
  Photo,
  Location,
  accept,
} from "../components/CollectionForms";

const root = "/recycling";
const types = {
  PLASTIC: BottleWine,
  PAPER: Newspaper,
  CARDBOARD: Box,
  GLASS: GlassWater,
  METAL: Wrench,
  E_WASTE: Monitor,
  TEXTILES: Shirt,
  OTHER: Recycle,
};
const statuses = [
  "PENDING",
  "APPROVED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COLLECTED",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
];
const display = (s) =>
  s === "E_WASTE"
    ? "Electronic waste"
    : s[0] + s.slice(1).replaceAll("_", " ").toLowerCase();
const time = (s) => new Date(s).toLocaleString();
const weight = {
  type: "number",
  min: ".001",
  step: ".001",
  max: "999999999.999",
  required: true,
};
function Photos({ label }) {
  const [files, set] = useState([]);
  return (
    <>
      <Input
        label={label + " · 1–3 JPEG, PNG or WebP files"}
        type="file"
        name="images"
        accept={accept}
        multiple
        required
        onChange={(e) => {
          const next = Array.from(e.target.files);
          const error =
            next.length > 3
              ? "Choose at most three photos."
              : next.some((file) => !accept.split(",").includes(file.type))
                ? "Choose JPEG, PNG or WebP photos."
                : "";
          e.target.setCustomValidity(error);
          set(error ? [] : next);
          if (error) e.target.reportValidity();
        }}
      />
      <div className="panels">
        {files.map((file, i) => (
          <Photo key={i} file={file} alt={"Preview " + (i + 1)} />
        ))}
      </div>
    </>
  );
}
function Safety() {
  return (
    <p className="rounded-xl bg-amber-50 p-4 text-amber-950">
      Electronic waste requires an authorized specialist and municipal
      procedures. If material may be hazardous, pause the pickup, leave it
      untouched and report the problem for specialist review.
    </p>
  );
}
function Editor({ row = {}, material, done }) {
  const [chosen, choose] = useState(row.material ?? material);
  return (
    <Card>
      <h2>{row.id ? "Edit pending listing" : "Request a pickup"}</h2>
      <Action
        url={row.id ? root + "/" + row.id + "/edit" : root}
        method={row.id ? "patch" : "post"}
        label={row.id ? "Save listing" : "Submit listing"}
        done={done}
        prepare={(f) => (row.id ? Object.fromEntries(f) : f)}
      >
        <div className="panels">
          <Input
            name="title"
            label="Title"
            required
            maxLength={120}
            defaultValue={row.title}
          />
          <Choice
            label="Material category"
            items={Object.keys(types)}
            value={chosen}
            onChange={(e) => choose(e.target.value)}
            name="material"
          />
        </div>
        <p>
          You select the material. An administrator verifies it. Estimates and
          photos do not count toward your verified total.
        </p>
        {["E_WASTE", "OTHER"].includes(chosen) && <Safety />}
        <Textarea
          label="Description and pickup instructions"
          name="description"
          maxLength={2000}
          required
          defaultValue={row.description}
        />
        <div className="panels">
          <Input
            label="Estimated weight (kg)"
            name="estimatedKg"
            {...weight}
            defaultValue={row.estimatedKg}
          />
          <Input
            type="date"
            label="Preferred pickup date"
            required
            name="preferredDate"
            min={new Date().toISOString().slice(0, 10)}
            defaultValue={row.preferredDate}
          />
        </div>
        {!row.id && <Photos label="Material photos" />}
        <Ward value={row.wardId} />
        <Textarea
          label="Private pickup address"
          name="address"
          required
          maxLength={500}
          defaultValue={row.address}
        />
        <Location row={row} edit />
      </Action>
    </Card>
  );
}
function Summary({ admin }) {
  return (
    <Load url={root + "/stats"}>
      {(s) => (
        <>
          <div className="panels">
            <StatCard
              title={admin ? "Total requests" : "My requests"}
              value={s.total}
            />
            <StatCard
              title="Verified recycled weight"
              value={s.verifiedKg + " kg"}
            />
            <StatCard title="Completed collections" value={s.completed} />
            {admin && (
              <>
                <StatCard title="Pending approval" value={s.pending} />
                <StatCard title="Scheduled pickups" value={s.scheduled} />
                <StatCard
                  title="Pending verification"
                  value={s.awaitingVerification}
                />
              </>
            )}
          </div>
          {admin && s.total > 0 && (
            <Card>
              <h2>Requests by material</h2>
              <div className="min-w-0 overflow-hidden">
                <ResponsiveContainer
                  width="100%"
                  height={70 + 38 * s.categories.length}
                >
                  <BarChart
                    layout="vertical"
                    data={s.categories.map((c) => ({
                      ...c,
                      name: display(c.material),
                    }))}
                  >
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={100}
                      fontSize={12}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="requests"
                      fill="#047857"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="panels">
                {s.categories.map((c) => (
                  <p key={c.material}>
                    {display(c.material)} · {c.requests} requests ·{" "}
                    {c.verifiedKg} kg verified
                  </p>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </Load>
  );
}
function Filters({ apply, filters }) {
  const query = new URLSearchParams(filters);
  return (
    <Card>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          apply(
            new URLSearchParams(
              [...new FormData(e.target)].filter(([, v]) => v.trim()),
            ).toString(),
          );
        }}
      >
        <div className="panels">
          <Input
            name="search"
            defaultValue={query.get("search") ?? ""}
            label="Search titles"
            maxLength={120}
          />
          <Choice
            name="material"
            label="Category"
            defaultValue={query.get("material") ?? ""}
            items={Object.keys(types)}
            blank="All materials"
          />
          <Ward filter value={query.get("wardId") ?? ""} />
          <Choice
            name="status"
            label="Status"
            defaultValue={query.get("status") ?? ""}
            items={statuses}
            blank="All statuses"
          />
          <Input
            name="date"
            defaultValue={query.get("date") ?? ""}
            type="date"
            label="Preferred date"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button>Apply filters</Button>
          <Button type="reset" className="status" onClick={() => apply("")}>
            Clear filters
          </Button>
        </div>
      </form>
    </Card>
  );
}
function Actions({ row: r, role, done }) {
  const url = root + "/" + r.id + "/",
    status = r.status;
  const reason = (event, label, field) => (
    <Action url={url + event} label={label} done={done} confirm>
      <Textarea label={field} required name="reason" maxLength={500} />
    </Action>
  );
  const special = r.material === "E_WASTE" && (
    <label>
      <input required name="specialistConfirmed" type="checkbox" /> Authorized
      specialist and handling procedure confirmed
    </label>
  );
  if (role === "CITIZEN")
    return status === "PENDING" ? (
      <>
        <Action
          url={url + "withdraw"}
          done={done}
          confirm
          label="Cancel my listing"
        />
      </>
    ) : null;
  if (role === "WORKER")
    return (
      <div className="stack">
        <Safety />
        {r.problem ? (
          <p role="alert">Paused for administrator review · {r.problem}</p>
        ) : (
          <>
            {status === "ASSIGNED" && (
              <Action label="Start pickup" url={url + "start"} done={done} />
            )}
            {status === "IN_PROGRESS" && (
              <>
                {!r.photos.some((p) => p.kind === "EVIDENCE") && (
                  <Action
                    label="Upload evidence"
                    method="post"
                    url={url + "evidence"}
                    prepare={(f) => f}
                    done={done}
                  >
                    <Photos label="Collection evidence" />
                  </Action>
                )}
                <Action
                  label="Mark collected"
                  url={url + "collect"}
                  done={done}
                  disabled={!r.photos.some((p) => p.kind === "EVIDENCE")}
                  confirm
                >
                  <Input
                    name="actualKg"
                    label="Actual collected weight (kg)"
                    {...weight}
                  />
                  <Textarea
                    name="condition"
                    label="Material condition"
                    maxLength={500}
                    required
                  />
                </Action>
              </>
            )}
            {["ASSIGNED", "IN_PROGRESS"].includes(status) &&
              reason("problem", "Report problem", "Describe the problem")}
          </>
        )}
      </div>
    );
  return (
    <div className="stack">
      {r.problem && (
        <>
          <p role="alert">Pickup paused · {r.problem}</p>
          {reason(
            "resolve",
            "Resolve problem",
            "Document resolution and clearance",
          )}
        </>
      )}
      {status === "PENDING" && (
        <>
          <Action
            label="Approve listing"
            url={url + "approve"}
            done={done}
            prepare={(f) => ({
              material: r.material,
              specialistConfirmed: f.has("specialistConfirmed"),
            })}
          >
            <label>
              <input type="checkbox" required name="verifiedMaterial" /> I
              verified the material as {display(r.material)}
            </label>
            {special}
          </Action>
          {reason(
            "reject",
            "Reject listing",
            "Rejection reason shared with citizen",
          )}
        </>
      )}
      {status === "APPROVED" && (
        <Assign row={r} pickup done={done}>
          {special}
        </Assign>
      )}
      {status === "COLLECTED" && (
        <Action
          url={url + "complete"}
          label="Complete recycling request"
          done={done}
          confirm
          prepare={(f) => ({
            verifiedKg: r.actualKg,
            evidenceVerified: f.has("verified"),
          })}
        >
          <label>
            <input type="checkbox" name="verified" required /> I reviewed the
            evidence and verified {r.actualKg} kg of {display(r.material)}
          </label>
        </Action>
      )}
      {["PENDING", "APPROVED", "ASSIGNED", "IN_PROGRESS"].includes(status) && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Administrative cancellation
          </summary>
          {reason(
            "cancel",
            "Cancel pickup",
            "Cancellation reason shared with citizen",
          )}
        </details>
      )}
    </div>
  );
}
function Detail({ r, role, done }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <>
        <Button className="status" onClick={() => setEditing(false)}>
          Discard changes
        </Button>
        <Editor row={r} done={done} />
      </>
    );
  return (
    <div className="stack">
      <Card>
        <Badge>{display(r.status)}</Badge>
        <h2>
          #{r.id} · {r.title}
        </h2>
        <p>
          {display(r.material)} · {r.estimatedKg} kg estimated · {r.ward}
        </p>
        <p>
          Preferred {r.preferredDate}
          {r.scheduledAt && " · Scheduled " + time(r.scheduledAt)}
        </p>
        {r.reason && <p>Reason · {r.reason}</p>}
        {r.verifiedKg && <strong>{r.verifiedKg} kg verified</strong>}
        <p className="whitespace-pre-wrap my-3">{r.description}</p>
        {r.material === "E_WASTE" && role !== "WORKER" && <Safety />}
        <div className="panels">
          {r.photos.map((p) => (
            <figure key={p.id}>
              <Photo
                src={root + "/" + r.id + "/photos/" + p.id}
                alt={display(p.kind) + " photo"}
              />
              <figcaption>{display(p.kind)}</figcaption>
            </figure>
          ))}
        </div>
        {r.actualKg && (
          <p>
            Recorded weight · {r.actualKg} kg · {r.materialCondition}
          </p>
        )}
      </Card>
      <div className="panels">
        <Card>
          <h2>Pickup location</h2>
          <p>{r.address}</p>
          <Location row={r} />
        </Card>
        <Card>
          <div className="stack">
            <h2>Pickup progress</h2>
            {r.workerId && <p>Worker #{r.workerId}</p>}
            {role === "CITIZEN" && r.status === "PENDING" && (
              <Button onClick={() => setEditing(true)}>Edit listing</Button>
            )}
            <Actions row={r} role={role} done={done} />
            <ol>
              {r.history.map((h, i) => (
                <li key={i} className="border-t border-line py-2">
                  {display(h.event)} · {display(h.status)}
                  <br />
                  {time(h.createdAt)} {h.notes}
                </li>
              ))}
            </ol>
          </div>
        </Card>
      </div>
    </div>
  );
}
export default function Recycling() {
  const {
    user: { role },
  } = useAuth();
  const admin = role === "ADMIN",
    worker = role === "WORKER";
  const [rev, refresh] = useState(0),
    [key, open] = useState(null),
    [material, choose] = useState(null),
    [page, setPage] = useState(1),
    [filters, apply] = useState("");
  function show(id = null, category = null) {
    open(id);
    choose(category);
    refresh((n) => n + 1);
    window.scrollTo(0, 0);
  }
  const done = (r) => show(worker && r.status === "COLLECTED" ? null : r.id);
  return (
    <div className="stack min-w-0 [overflow-wrap:anywhere]" key={rev}>
      {key || material ? (
        <>
          <Button className="status" onClick={() => show()}>
            Back to pickups
          </Button>
          {key ? (
            <Load url={root + "/" + key}>
              {(r) => <Detail r={r} role={role} done={done} />}
            </Load>
          ) : (
            <Editor material={material} done={done} />
          )}
        </>
      ) : (
        <>
          {!worker && <Summary admin={admin} />}
          {role === "CITIZEN" && (
            <Card>
              <h2>What would you like to recycle?</h2>
              <p>Choose a material to request municipal collection.</p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                {Object.entries(types).map(([m, Icon]) => (
                  <button
                    className="grid justify-items-center gap-2 p-3 rounded-xl border border-line bg-emerald-50 hover:border-primary text-primary font-semibold"
                    key={m}
                    onClick={() => show(null, m)}
                  >
                    <Icon />
                    {display(m)}
                  </button>
                ))}
              </div>
            </Card>
          )}
          {admin && (
            <Filters
              key={filters}
              filters={filters}
              apply={(next) => {
                setPage(1);
                apply(next);
              }}
            />
          )}
          <h2>
            {admin
              ? "Recycling requests"
              : worker
                ? "My assigned pickups"
                : "My recycling history"}
          </h2>
          <Load
            url={
              root +
              "?page=" +
              page +
              "&limit=20" +
              (filters ? "&" + filters : "")
            }
          >
            {(rows) => (
              <>
                {rows.length ? (
                  <div className="panels">
                    {rows.map((r) => (
                      <Card key={r.id}>
                        <div className="stack">
                          <div>
                            <Badge>{display(r.status)}</Badge>
                            <h3>{r.title}</h3>
                            <p>
                              {display(r.material)} ·{" "}
                              {r.verifiedKg
                                ? r.verifiedKg + " kg verified"
                                : r.estimatedKg + " kg estimated"}
                            </p>
                            <p>
                              {r.ward} ·{" "}
                              {r.scheduledAt
                                ? time(r.scheduledAt)
                                : "Preferred " + r.preferredDate}
                            </p>
                            {r.problem && <strong>Problem reported</strong>}
                          </div>
                          <Button onClick={() => show(r.id)}>
                            View pickup #{r.id}
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <EmptyState>No matching recycling requests.</EmptyState>
                )}
                {(page > 1 || rows.length === 20) && (
                  <Pagination
                    page={page}
                    setPage={setPage}
                    more={rows.length === 20}
                  />
                )}
              </>
            )}
          </Load>
        </>
      )}
    </div>
  );
}
