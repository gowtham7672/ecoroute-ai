import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapContainer, TileLayer, CircleMarker, Tooltip } from "react-leaflet";
import { Action, Photo } from "../components/CollectionForms";
import { Badge, Card, EmptyState, Pagination } from "../components/ui";
import { Load } from "../hooks/data";

const tabs = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  DISMISSED: "Dismissed",
  UNCHECKED: "Needs a check",
};
const base = "/admin/duplicates";
const date = (value) => new Date(value).toLocaleString();

function Report({ row, side }) {
  const key = row[side + "Id"],
    photo = row[side + "Image"];
  const label = side === "first" ? "A" : "B";
  return (
    <section className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
      <h2>
        {label} · {row[side + "Title"]}
      </h2>
      <Link className="textlink text-sm" to={"/admin/complaints/" + key}>
        {row[side + "Number"]}
      </Link>
      <p>{row[side + "Address"]}</p>
      <p className="text-sm">
        {date(row[side + "Time"])} · {row[side + "Status"]}
      </p>
      {photo ? (
        <Photo
          src={"/complaints/" + key + "/images/" + photo}
          alt={"Matching photo " + label}
        />
      ) : (
        <p>Photo reference unavailable</p>
      )}
    </section>
  );
}

function Locations({ row }) {
  const a = [Number(row.firstLat), Number(row.firstLng)],
    b = [Number(row.secondLat), Number(row.secondLng)];
  if (Math.abs(a[1] - b[1]) > 180) b[1] += b[1] < a[1] ? 360 : -360;
  return (
    <div>
      <MapContainer
        className="h-56 isolate rounded-xl"
        bounds={[a, b]}
        boundsOptions={{ padding: [32, 32], maxZoom: 18 }}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {[a, b].map((point, i) => (
          <CircleMarker
            key={i}
            center={point}
            radius={i ? 6 : 10}
            pathOptions={{ color: i ? "#1d4ed8" : "#047857", fillOpacity: 0.7 }}
          >
            <Tooltip permanent direction={i ? "right" : "left"}>
              {i ? "B" : "A"}
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
      <p className="text-sm mt-2">
        A · {row.firstLat}, {row.firstLng}　 B · {row.secondLat},{" "}
        {row.secondLng}
      </p>
    </div>
  );
}

function Match({ row, done }) {
  return (
    <Card>
      <div className="stack min-w-0">
        <div className="flex flex-wrap gap-3 items-center">
          <Badge>{tabs[row.status]}</Badge>
          <strong>Hash distance {row.hashDistance} / 64</strong>
          <span>{Number(row.metres).toFixed(1)} m apart</span>
          {row.seconds != null && (
            <span>
              {Math.floor(row.seconds / 3600)} h{" "}
              {Math.floor((row.seconds % 3600) / 60)} min {row.seconds % 60} s
              apart
            </span>
          )}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <Report row={row} side="first" />
          <Report row={row} side="second" />
        </div>
        <Locations row={row} />
        {row.status === "PENDING" ? (
          <>
            <p>
              Confirm only if one collection covers both reports. An existing
              assignment takes priority. Otherwise report A leads the
              collection.
            </p>
            <div className="flex flex-wrap gap-3">
              <Action
                label="Confirm duplicate"
                confirm
                url={base + "/" + row.id + "/confirm"}
                done={done}
              />
              <Action
                label="Dismiss match"
                confirm
                url={base + "/" + row.id + "/dismiss"}
                done={done}
              />
            </div>
          </>
        ) : (
          row.reviewedAt && <p>Reviewed {date(row.reviewedAt)}</p>
        )}
      </div>
    </Card>
  );
}

export default function Duplicates() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status");
  const status = Object.hasOwn(tabs, raw) ? raw : "PENDING";
  const [page, setPage] = useState(1),
    [version, refresh] = useState(0);
  const done = () => {
    refresh((v) => v + 1);
    setPage(1);
  };
  const unchecked = status === "UNCHECKED";
  const url =
    base +
    (unchecked ? "/unchecked?" : "?status=" + status + "&") +
    "limit=4&page=" +
    page;
  return (
    <div className="stack min-w-0">
      <p>
        Compare the photos and locations before deciding. A lower hash distance
        means the images look more alike. Different camera angles can hide a
        match.
      </p>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Review status"
      >
        {Object.entries(tabs).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === status}
            className="rounded-full border border-line px-4 py-2 font-semibold aria-pressed:bg-ink aria-pressed:text-white focus-visible:outline-2"
            onClick={() => {
              setPage(1);
              setParams({ status: key });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <Load key={version} url={url}>
        {({ items, more }) => (
          <>
            {!items.length && (
              <EmptyState>
                {unchecked
                  ? "No reports need a check."
                  : "No " + tabs[status].toLowerCase() + " matches."}
              </EmptyState>
            )}
            {items.map((row) =>
              unchecked ? (
                <Card key={row.id}>
                  <Link
                    className="textlink [overflow-wrap:anywhere]"
                    to={"/admin/complaints/" + row.id}
                  >
                    {row.title} · {row.number}
                  </Link>
                  <p>
                    {row.state === "FAILED"
                      ? "Photo check incomplete"
                      : "Not yet checked"}
                  </p>
                  <Action
                    method="post"
                    url={base + "/retry/" + row.id}
                    label="Run duplicate check"
                    done={done}
                  />
                </Card>
              ) : (
                <Match key={row.id} row={row} done={done} />
              ),
            )}
            {(more || page > 1) && (
              <Pagination page={page} setPage={setPage} more={more} />
            )}
          </>
        )}
      </Load>
    </div>
  );
}
