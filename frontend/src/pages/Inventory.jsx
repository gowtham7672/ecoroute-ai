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
      <ProgressBar value={Number(r.fill)} /> {Number(r.fill)}%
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
      <Load url={vehicles ? "/admin/vehicles" : "/bins"}>
        {(rows) => (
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
              }}
            />
          </>
        )}
      </Load>
    </Card>
  );
}
