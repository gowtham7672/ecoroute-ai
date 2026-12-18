import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { Load, message } from "../hooks/data";
import { Button, Card, PageHeader } from "./ui";
import { Photo } from "./CollectionForms";

export function WasteDetectionViewer({ image, admin, reload }) {
  const [selected, select] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { id, width, height, status, model, assessment, detections } = image;
  const base = "/complaints/" + image.complaintId;
  async function run(review) {
    setBusy(true);
    setError("");
    try {
      if (review)
        await api.patch("/admin/ai/review/" + id, {
          ...review,
          attempt: image.attempt,
        });
      else await api.post("/admin/ai/reprocess/" + id, {}, { timeout: 60000 });
      reload();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  const boxes =
    width && height && detections.length > 0 ? (
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox={`0 0 ${width} ${height}`}
      >
        {detections.map(({ box: b }, i) => (
          <rect
            key={i}
            x={b.x1}
            y={b.y1}
            width={b.x2 - b.x1}
            height={b.y2 - b.y1}
            vectorEffect="non-scaling-stroke"
            strokeWidth={selected === i ? 4 : 2}
            stroke={selected === i ? "#ffbd00" : "#00ffaa"}
            fill={selected === i ? "#ffbd0033" : "none"}
          />
        ))}
      </svg>
    ) : null;
  return (
    <section className="grid min-w-0 gap-3 mt-4 [overflow-wrap:anywhere]">
      <h3>Photo analysis · {status}</h3>
      <Photo
        natural
        src={base + "/images/" + id}
        alt="Reported waste"
        overlay={boxes}
      />
      {status !== "COMPLETED" && (
        <p role="status">
          {status === "PENDING"
            ? "Analysis pending. Refresh to check progress."
            : "Analysis unavailable. Your report is saved."}{" "}
          {model && "Showing the last successful result."}
        </p>
      )}
      {model && (
        <>
          <p>
            {model.name} · {model.version} · {image.processingTimeMs} ms
          </p>
          {!detections.length && (
            <p>No objects detected above the threshold.</p>
          )}
          {detections.map((d, i) => (
            <button
              type="button"
              key={i}
              className="rounded-lg border p-2 text-left aria-pressed:bg-amber-100"
              aria-pressed={selected === i}
              onClick={() => select(selected === i ? null : i)}
            >
              {i + 1}. {d.label} · {Math.round(d.confidence * 100)}% ·{" "}
              {d.category ?? "Material unknown"}
            </button>
          ))}
          {!!image.annotated && (
            <details>
              <summary className="cursor-pointer">Annotated photo</summary>
              <Photo
                natural
                alt="Annotated waste detections"
                src={base + "/ai-analysis/images/" + id + "/annotated"}
              />
            </details>
          )}
          <strong>Dumping assessment · {assessment.suspicion_level}</strong>
          <p>{assessment.explanation}</p>
          <p>
            {image.review ||
              (assessment.requires_admin_review
                ? "Administrator review required"
                : "No review requested")}
          </p>
        </>
      )}
      {admin && (
        <>
          {image.reviewNote && <p>{image.reviewNote}</p>}
          {status === "COMPLETED" && (
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run({
                  decision: f.get("decision"),
                  note: f.get("note"),
                  dumpingConfirmed:
                    f.get("dumping") === "" ? null : f.get("dumping") === "yes",
                  verifiedMaterial: f.get("material") || null,
                });
              }}
            >
              <label>
                Review decision{" "}
                <select
                  name="decision"
                  defaultValue={image.review ?? "APPROVED"}
                >
                  <option>APPROVED</option>
                  <option>REJECTED</option>
                  <option>CORRECTED</option>
                </select>
              </label>
              <p>
                Record only independently verified facts. Object detections
                alone cannot establish material or illegal dumping.
              </p>
              <label>
                Dumping finding{" "}
                <select
                  name="dumping"
                  defaultValue={
                    image.dumpingConfirmed == null
                      ? ""
                      : image.dumpingConfirmed
                        ? "yes"
                        : "no"
                  }
                >
                  <option value="">Unverified</option>
                  <option value="yes">Confirmed</option>
                  <option value="no">Ruled out</option>
                </select>
              </label>
              <label>
                Verified material{" "}
                <select
                  name="material"
                  defaultValue={image.verifiedMaterial ?? ""}
                >
                  <option value="">Unverified</option>
                  {[
                    "PLASTIC",
                    "PAPER",
                    "CARDBOARD",
                    "GLASS",
                    "METAL",
                    "E_WASTE",
                    "TEXTILES",
                    "OTHER",
                  ].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Reason or correction
                <textarea
                  className="block w-full border rounded p-2"
                  required
                  maxLength={500}
                  name="note"
                />
              </label>
              <Button disabled={busy}>Save review</Button>
            </form>
          )}
          <Button disabled={busy} onClick={() => run()}>
            Reprocess photo
          </Button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
export function Analysis({ id, admin }) {
  const [version, reload] = useState(0);
  return (
    <Load key={version} url={"/complaints/" + id + "/ai-analysis"}>
      {(images) =>
        images.map((image) => (
          <WasteDetectionViewer
            key={image.id}
            image={image}
            admin={admin}
            reload={() => reload(version + 1)}
          />
        ))
      }
    </Load>
  );
}
export function Insights() {
  const [page, setPage] = useState(1);
  return (
    <div className="stack">
      <PageHeader title="AI insights" />
      <Load url={"/admin/ai/detections?page=" + page}>
        {({ totals, objects, categories, images, limit }) => (
          <>
            <Card>
              <h2>Photo processing</h2>
              <p>
                {totals.processed} processed · {totals.successful} successful ·{" "}
                {totals.failed} failed
              </p>
              <p>
                {totals.awaiting} suspected dumping{" "}
                {totals.awaiting === 1 ? "photo" : "photos"} awaiting review
              </p>
            </Card>
            {[
              [objects, "Detected objects"],
              [categories, "Waste categories"],
            ].map(([rows, title]) => (
              <Card key={title}>
                <h2>{title}</h2>
                {rows.length ? (
                  rows.map((r) => (
                    <p key={r.label}>
                      {r.label} · {r.count}
                    </p>
                  ))
                ) : (
                  <p>No detections recorded</p>
                )}
              </Card>
            ))}
            <Card>
              <h2>Complaint photos</h2>
              {images.map((i) => (
                <p key={i.id}>
                  <Link
                    className="textlink"
                    to={"/admin/complaints/" + i.complaintId}
                  >
                    Complaint #{i.complaintId} · Photo #{i.id}
                  </Link>{" "}
                  · {i.status}{" "}
                  {i.assessment?.requires_admin_review &&
                    !i.review &&
                    "· Needs review"}
                </p>
              ))}
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>{" "}
              {page}{" "}
              <Button
                disabled={page * limit >= totals.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </Card>
          </>
        )}
      </Load>
    </div>
  );
}
