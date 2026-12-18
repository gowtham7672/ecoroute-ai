import { Link } from "react-router-dom";
import { useState } from "react";
import { BinForm, Assign } from "../components/CollectionForms";
import { Modal, Button } from "../components/ui";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { divIcon } from "leaflet";
import { Load } from "../hooks/data";
import {
  Badge,
  Card,
  DataTable,
  ProgressBar,
  EmptyState,
} from "../components/ui";
const marker = divIcon({
  className: "rounded-full bg-primary border-4 border-white shadow-lg",
  iconSize: [22, 22],
});
const demo = (r) => (r.isDemo ? <Badge>Demo</Badge> : "Municipal");
const fill = (r) =>
  r.fill == null ? (
    "No reading"
  ) : (
    <>
      <ProgressBar value={Number(r.fill)} /> {Number(r.fill)}%{" "}
      {r.fillSource ?? "Source unknown"}
    </>
  );
function BinMap({ rows }) {
  const points = rows.filter((r) =>
    [r.latitude, r.longitude].every(
      (n) => n != null && n !== "" && Number.isFinite(+n),
    ),
  );
  const position = (r) => [+r.latitude, +r.longitude];
  return points.length ? (
    <MapContainer
      className="h-80 rounded-xl isolate mb-5"
      bounds={points.map(position)}
      boundsOptions={{ padding: [26, 26], maxZoom: 16 }}
      scrollWheelZoom={false}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {points.map((r) => (
        <Marker key={r.id} position={position(r)} icon={marker} title={r.name}>
          <Popup>
            {demo(r)}
            <br />
            {r.name} · {r.code}
            <br />
            {r.ward} · {r.type} · {Number(r.capacity)} kg
            <br />
            {r.status} · {fill(r)}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  ) : (
    <EmptyState>No mapped coordinates available.</EmptyState>
  );
}
export default function Inventory({ vehicles, map }) {
  const [showDemo, setShowDemo] = useState(false);
  const [edit, set] = useState(null),
    [version, reload] = useState(0);
  const done = () => {
    set(null);
    reload(version + 1);
  };
  const manage = !map && !vehicles;
  const columns = vehicles
    ? {
        Registration: (r) => r.registration,
        Worker: (r) => r.worker ?? "Unassigned",
      }
    : {
        Name: (r) => r.name,
        Code: (r) => r.code,
        Ward: (r) => r.ward,
        Fill: fill,
      };
  return (
    <Card>
      {manage && (
        <div className="mb-5 space-y-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showDemo}
              onChange={(e) => setShowDemo(e.target.checked)}
            />
            Show demonstration bins only
          </label>
          {showDemo ? (
            <p>
              Illustrative road locations only. These sites are unverified and
              cannot be dispatched.
            </p>
          ) : (
            <p>
              Register only confirmed municipal bins. Active bins appear on the
              citizen map.
            </p>
          )}
          {!showDemo && (
            <Button className="action mb-5" onClick={() => set({ row: {} })}>
              Create bin
            </Button>
          )}
        </div>
      )}
      {edit && (
        <Modal
          open
          title={
            edit.assign
              ? "Schedule collection"
              : edit.row.id
                ? "Edit bin"
                : "New bin"
          }
          onClose={() => set(null)}
        >
          {edit.assign ? (
            <Assign row={edit.row} bin done={done} />
          ) : (
            <BinForm row={edit.row} done={done} />
          )}
        </Modal>
      )}
      {vehicles && (
        <Link className="textlink" to="/admin/routes">
          Manage vehicles and depots
        </Link>
      )}
      <Load key={version} url={vehicles ? "/admin/vehicles" : "/bins"}>
        {(all) => {
          const rows = all.filter(
            (r) => vehicles || Boolean(r.isDemo) === (manage && showDemo),
          );
          if (map && !rows.length)
            return (
              <EmptyState>
                No active municipal bins are registered yet. You can still
                report waste from your dashboard.
              </EmptyState>
            );
          return (
            <>
              {map && <BinMap rows={rows} />}
              <DataTable
                rows={rows}
                columns={{
                  Source: demo,
                  ...columns,
                  Type: (r) => r.type,
                  Capacity: (r) => Number(r.capacity) + " kg",
                  Status: (r) => r.status,
                  ...(manage
                    ? {
                        Actions: (row) =>
                          row.activeTask ? (
                            <Badge>Collection active</Badge>
                          ) : (
                            <div className="flex gap-3">
                              <button
                                className="textlink"
                                onClick={() => set({ row })}
                              >
                                Edit
                              </button>
                              {!row.isDemo && row.status === "ACTIVE" && (
                                <button
                                  className="textlink"
                                  onClick={() => set({ row, assign: true })}
                                >
                                  Assign Worker
                                </button>
                              )}
                            </div>
                          ),
                      }
                    : {}),
                }}
              />
            </>
          );
        }}
      </Load>
    </Card>
  );
}
