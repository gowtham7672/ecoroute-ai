import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import { divIcon } from "leaflet";
import { LocateFixed, ImagePlus } from "lucide-react";
import {
  Button,
  Input,
  Select,
  Textarea,
  Card,
  ErrorState,
  ProgressBar,
  Spinner,
} from "./ui";
import { Load, message } from "../hooks/data";
import api from "../api/client";

export const priority = ["LOW", "MEDIUM", "HIGH", "CRITICAL", "URGENT"];
export function Choice({ items, blank, ...props }) {
  return (
    <Select {...props}>
      {blank && <option value="">{blank}</option>}
      {items.map((v) => (
        <option key={v} value={v}>
          {v.replaceAll("_", " ")}
        </option>
      ))}
    </Select>
  );
}
export function Ward({ filter = false, value }) {
  return (
    <Load url="/wards">
      {(rows) => (
        <Select
          label="Ward"
          name="wardId"
          required={!filter}
          defaultValue={value}
        >
          <option value="">{filter ? "All wards" : "Select ward"}</option>
          {rows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {!!w.isDemo && " · Demo"}
            </option>
          ))}
        </Select>
      )}
    </Load>
  );
}
export function Photo({ src, file, alt, small, natural, overlay }) {
  const [url, set] = useState("");
  useEffect(() => {
    let object,
      live = true;
    set("");
    async function load() {
      try {
        const blob =
          file ?? (await api.get(src, { responseType: "blob" })).data;
        if (live) {
          object = URL.createObjectURL(blob);
          set(object);
        }
      } catch {
        if (live) set("failed");
      }
    }
    load();
    return () => {
      live = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [src, file]);
  if (!url) return <Spinner />;
  if (url === "failed") return <p>Photo unavailable</p>;
  return (
    <a
      className={natural ? "relative block" : undefined}
      target="_blank"
      rel="noreferrer"
      href={url}
    >
      <img
        className={
          natural
            ? "block w-full h-auto"
            : small
              ? "h-16 w-20 rounded-lg object-cover"
              : "rounded-xl w-full h-48 bg-slate-100 object-contain"
        }
        alt={alt}
        src={url}
      />
      {overlay}
    </a>
  );
}
const marker = divIcon({
  className: "rounded-full bg-primary border-4 border-white shadow-lg",
  iconSize: [24, 24],
});
function Pin({ point, change }) {
  const map = useMapEvents({ click: (e) => change?.(e.latlng) });
  const [lat, lng] = point ?? [];
  useEffect(() => {
    if (lat != null)
      map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: false });
  }, [lat, lng, map]);
  return point ? (
    <Marker
      title={
        change
          ? "Selected location. Use latitude and longitude fields to adjust."
          : "Recorded location"
      }
      icon={marker}
      position={point}
      draggable={!!change}
      eventHandlers={{ dragend: (e) => change?.(e.target.getLatLng()) }}
    />
  ) : null;
}
export function Location({ row = {}, edit = false }) {
  const [coords, set] = useState([row.latitude ?? "", row.longitude ?? ""]);
  const [error, warn] = useState("");
  const valid = coords.every(
    (v, i) => v !== "" && Math.abs(Number(v)) <= (i ? 180 : 90),
  );
  function change({ lat, lng }) {
    warn("");
    set([lat.toFixed(7), lng.toFixed(7)]);
  }
  function locate() {
    if (!navigator.geolocation)
      return warn("Location unavailable. Pick a point on the map.");
    navigator.geolocation.getCurrentPosition(
      (p) => change({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => warn("Location denied or unavailable. Select a point manually."),
      { timeout: 10000 },
    );
  }
  return (
    <div className="stack">
      {edit && (
        <>
          <p>Click the map, drag the pin or enter coordinates.</p>
          <Button type="button" className="status" onClick={locate}>
            <LocateFixed size={18} />
            Use My Location
          </Button>
          {error && <ErrorState>{error}</ErrorState>}
        </>
      )}
      <MapContainer
        className="h-72 rounded-xl isolate"
        center={valid ? coords.map(Number) : [20, 78]}
        zoom={valid ? 15 : 4}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <Pin
          point={valid ? coords.map(Number) : null}
          change={edit ? change : null}
        />
      </MapContainer>
      {edit && (
        <div className="grid sm:grid-cols-2 gap-3">
          {["Latitude", "Longitude"].map((label, i) => (
            <Input
              key={label}
              type="number"
              step="any"
              required
              min={i ? -180 : -90}
              max={i ? 180 : 90}
              label={label}
              name={label.toLowerCase()}
              value={coords[i]}
              onChange={(e) =>
                set(coords.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
export function Action({
  url,
  method = "patch",
  label,
  children,
  prepare,
  done,
  confirm = false,
  disabled = false,
}) {
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [progress, set] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    if (confirm && !window.confirm(label + "?")) return;
    wait(true);
    warn("");
    try {
      const data = prepare ? prepare(form) : Object.fromEntries(form);
      const response = await api.request({
        ...(url === "/admin/routes/optimize" ? { timeout: 60000 } : {}),
        ...(url === "/complaints" ? { timeout: 120000 } : {}),
        url,
        method,
        data,
        onUploadProgress: (e) => {
          if (e.total && data instanceof FormData)
            set(Math.round((e.loaded * 100) / e.total));
        },
      });
      const result = response.data.data;
      toast.success(
        url === "/complaints" ? "Submitted " + result.number : "Changes saved",
      );
      done(result);
    } catch (e) {
      warn(
        e.response?.data?.error === "Record already exists"
          ? "This code or assignment already exists. Refresh and check the record."
          : e.response?.status === 400 &&
              e.response.data?.error === "Invalid input"
            ? "Check required fields, coordinates, quantities and any scheduled time."
            : message(e),
      );
    } finally {
      wait(false);
      set(null);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      {children}
      {error && <ErrorState>{error}</ErrorState>}
      {progress != null && (
        <div>
          Uploading {progress}%{" "}
          <ProgressBar label="Upload progress" value={progress} />
        </div>
      )}
      <Button loading={busy} disabled={disabled}>
        {label}
      </Button>
    </form>
  );
}
export const accept = "image/jpeg,image/png,image/webp";
export function Report() {
  const navigate = useNavigate();
  const [files, set] = useState([]);
  function add(list) {
    const next = files.concat([...list]);
    if (
      next.length > 3 ||
      next.some((f) => f.size > 5242880 || !accept.split(",").includes(f.type))
    )
      return toast.error(
        "Choose up to three JPEG, PNG or WebP photos, 5 MB each.",
      );
    set(next);
  }
  return (
    <Card>
      <Action
        method="post"
        url="/complaints"
        label="Submit Complaint"
        disabled={!files.length}
        prepare={(form) => {
          files.forEach((f) => form.append("images", f));
          return form;
        }}
        done={(r) => navigate("/citizen/complaints/" + r.id)}
      >
        <div className="panels">
          <div className="stack content-start">
            <small>01 · Report details</small>
            <Input
              required
              label="Complaint title"
              name="title"
              maxLength={120}
            />
            <Textarea
              required
              rows={4}
              label="Description"
              name="description"
              maxLength={2000}
            />
            <Ward />
            <Choice
              name="locationType"
              label="Location type"
              items={[
                "STREET",
                "PUBLIC_SPACE",
                "RESIDENTIAL",
                "COMMERCIAL",
                "OTHER",
              ]}
            />
            <Input required label="Address" name="address" maxLength={500} />
          </div>
          <div className="stack content-start">
            <small>02 · Waste location</small>
            <Location edit />
          </div>
        </div>
        <small>03 · Photos</small>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            add(e.dataTransfer.files);
          }}
          className="grid justify-items-center gap-3 bg-emerald-50 rounded-xl border-dashed border-2 border-emerald-700 p-5 text-primary"
        >
          <ImagePlus />
          Drop or choose 1–3 photos · JPEG, PNG or WebP · 5 MB each
          <input
            className="max-w-full p-2"
            type="file"
            multiple
            accept={accept}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <div className="panels">
          {files.map((file, i) => (
            <div key={i}>
              <Photo file={file} alt={"Photo " + (i + 1)} />
              <button
                type="button"
                className="textlink"
                onClick={() => set(files.filter((_, j) => i !== j))}
              >
                Remove photo {i + 1}
              </button>
            </div>
          ))}
        </div>
      </Action>
    </Card>
  );
}
export function BinForm({ row = {}, done }) {
  return (
    <Action
      url={"/admin/bins" + (row.id ? "/" + row.id : "")}
      method={row.id ? "patch" : "post"}
      label="Save bin"
      confirm
      done={done}
      prepare={(f) => {
        const v = Object.fromEntries(f);
        if (!v.fill) v.fill = null;
        if (
          row.id &&
          Number(row.fill) === Number(v.fill) &&
          !!v.fill === (row.fill != null)
        )
          delete v.fill;
        return v;
      }}
    >
      <Input
        required
        name="name"
        label="Bin name"
        maxLength={120}
        defaultValue={row.name}
      />
      <Input
        required
        name="code"
        label="Unique code"
        maxLength={120}
        defaultValue={row.code}
      />
      <Ward value={row.wardId} />
      <Choice
        name="type"
        label="Waste type"
        items={["DRY", "WET", "MIXED", "RECYCLABLE", "HAZARDOUS"]}
        defaultValue={row.type}
      />
      <Choice
        name="status"
        label="Status"
        items={["ACTIVE", "INACTIVE", "MAINTENANCE"]}
        defaultValue={row.status}
      />
      <Input
        required
        label="Capacity (kg)"
        name="capacity"
        type="number"
        min=".001"
        step=".001"
        max="999999999.999"
        defaultValue={row.capacity}
      />
      <Input
        label="Manual fill (%) · blank if unknown"
        name="fill"
        type="number"
        step=".01"
        min="0"
        max="100"
        defaultValue={row.fill ?? ""}
      />
      <Location row={row} edit />
    </Action>
  );
}
export function Assign({ row, bin = false, done, pickup = false, children }) {
  return (
    <Load url={"/admin/eligible-workers?wardId=" + row.wardId}>
      {(people) =>
        people.length ? (
          <Action
            url={pickup ? "/recycling/" + row.id + "/assign" : "/admin/tasks"}
            label={pickup ? "Schedule pickup" : "Assign Worker"}
            method={pickup ? "patch" : "post"}
            confirm
            done={done}
            prepare={(f) => ({
              ...(pickup
                ? {
                    workerId: f.get("workerId"),
                    specialistConfirmed: f.has("specialistConfirmed"),
                  }
                : {
                    ...Object.fromEntries(f),
                    [bin ? "binId" : "complaintId"]: row.id,
                  }),
              scheduledAt: new Date(f.get("scheduledAt")).toISOString(),
            })}
          >
            <Select name="workerId" label="Available workers" required>
              <option value="">Select worker</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} · {p.employeeCode} · {p.ward} · {p.availability}
                </option>
              ))}
            </Select>
            <Input
              required
              label="Scheduled collection (local time)"
              type="datetime-local"
              name="scheduledAt"
            />
            {pickup ? (
              children
            ) : row.priority ? (
              <p>Priority · {row.priority}</p>
            ) : (
              <Choice
                label="Priority"
                name="priority"
                defaultValue="MEDIUM"
                items={priority}
              />
            )}
          </Action>
        ) : (
          <p>
            No available workers in this ward. Check worker accounts and
            assignments.
          </p>
        )
      }
    </Load>
  );
}
