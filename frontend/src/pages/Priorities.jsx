import { useState } from "react";
import { Link } from "react-router-dom";
import { Load } from "../hooks/data";
import { Action, Choice } from "../components/CollectionForms";
import {
  Button,
  Card,
  Input,
  Textarea,
  DataTable,
  Badge,
  EmptyState,
} from "../components/ui";
const url = "/admin/priorities";
function Details({ row: r, importance, done }) {
  const b = r.breakdown,
    path = url + "/" + r.id;
  return (
    <>
      <Card>
        <h2>
          <Link className="textlink" to={"/admin/complaints/" + r.id}>
            {r.number}
          </Link>{" "}
          · {r.title}
        </h2>
        {r.overrideLevel && (
          <p>
            Administrator priority · {r.overrideLevel} · {r.overrideReason}
          </p>
        )}
        {b ? (
          <div className="stack">
            <p>
              {b.dataSource} · Calculated{" "}
              {new Date(r.calculatedAt).toLocaleString()} · {b.level} ·{" "}
              {b.score}/100
            </p>
            <DataTable
              rows={Object.keys(b.weights).map((id) => ({ id }))}
              columns={{
                Factor: (f) => f.id,
                Value: (f) => b.factors[f.id] ?? "Missing",
                Weight: (f) => b.weights[f.id] + "%",
                Points: (f) =>
                  b.factors[f.id] == null
                    ? "—"
                    : (
                        (b.weights[f.id] * b.factors[f.id]) /
                        b.coverage
                      ).toFixed(2),
              }}
            />
            <p>{b.explanation}</p>
            <p>
              {b.hours} hours waiting · {b.count} other reports within 250 m in
              30 days · {b.category ?? "Unknown location type"}
            </p>
            {b.binId && (
              <p>
                Bin #{b.binId} · Peak forecast fill from manual readings. Model
                trained on simulated data.
              </p>
            )}
          </div>
        ) : (
          <p>
            No calculation yet. Missing factors are excluded and available
            weights rescaled.
          </p>
        )}
      </Card>
      <div className="panels">
        <Card>
          <h2>Scoring inputs</h2>
          <Action
            label="Calculate priority"
            url={path + "/calculate"}
            method="post"
            done={done}
            prepare={(f) => ({
              kg: f.get("kg") ? Number(f.get("kg")) : null,
              note: f.get("note") || null,
              category: f.get("category") || null,
            })}
          >
            <Input
              label="Administrator estimate (kg)"
              type="number"
              min=".001"
              step=".001"
              name="kg"
              defaultValue={b?.inputs.kg ?? ""}
            />
            <Textarea
              label="Basis for estimate (required with weight)"
              name="note"
              maxLength={500}
              defaultValue={b?.inputs.note ?? ""}
            />
            <Choice
              label="Documented location"
              name="category"
              blank={"Use report · " + r.locationType}
              items={Object.keys(importance)}
              defaultValue={b?.inputs.category ?? ""}
            />
          </Action>
        </Card>
        <Card>
          <h2>Administrator decision</h2>
          <p>
            Overrides stay in effect across recalculations. The original score
            remains visible.
          </p>
          <Action
            label="Apply decision"
            url={path + "/override"}
            done={done}
            confirm
            prepare={(f) => ({
              level: f.get("level") === "RESTORE" ? null : f.get("level"),
              reason: f.get("reason"),
            })}
          >
            <Choice
              label="Priority"
              items={[
                "LOW",
                "MEDIUM",
                "HIGH",
                "CRITICAL",
                ...(b ? ["RESTORE"] : []),
              ]}
              name="level"
              blank="Choose a level"
              required
            />
            <Textarea label="Reason" name="reason" required maxLength={500} />
          </Action>
        </Card>
      </div>
    </>
  );
}
export default function Priorities() {
  const [high, filter] = useState(false),
    [id, choose] = useState(null),
    [rev, refresh] = useState(0);
  const done = () => refresh(rev + 1);
  return (
    <div className="stack">
      <Card>
        <div className="panels">
          <div>
            <h2>Active complaints</h2>
            <p>
              Ordered by effective priority, score and waiting time. Scores
              reflect the last calculation.
            </p>
            <label>
              <input
                type="checkbox"
                checked={high}
                onChange={(e) => {
                  choose(null);
                  filter(e.target.checked);
                }}
              />{" "}
              High and critical only
            </label>
          </div>
          <Action
            label="Recalculate all active complaints"
            url={url + "/recalculate"}
            method="post"
            done={done}
            confirm
          />
        </div>
      </Card>
      <Load key={rev} url={url + (high ? "?high=true" : "")}>
        {({ rows, importance }) =>
          rows.length ? (
            <>
              <Card>
                <DataTable
                  rows={rows}
                  columns={{
                    Review: (r) => (
                      <Button
                        aria-pressed={r.id === (id ?? rows[0].id)}
                        onClick={() => choose(r.id)}
                      >
                        {r.number}
                      </Button>
                    ),
                    Priority: (r) => (
                      <Badge>
                        {r.priority ?? "Unranked"}
                        {r.overrideLevel ? " · Manual" : ""}
                      </Badge>
                    ),
                    Score: (r) => r.breakdown?.score ?? "—",
                    Evidence: (r) =>
                      !r.breakdown
                        ? "Unscored"
                        : r.breakdown.incomplete
                          ? "Incomplete · " + r.breakdown.coverage + "%"
                          : "Complete",
                    Complaint: (r) => r.title,
                    Reported: (r) => new Date(r.createdAt).toLocaleString(),
                  }}
                />
              </Card>
              <Details
                key={id}
                row={rows.find((x) => x.id === id) ?? rows[0]}
                importance={importance}
                done={done}
              />
            </>
          ) : (
            <EmptyState>No matching active complaints.</EmptyState>
          )
        }
      </Load>
    </div>
  );
}
