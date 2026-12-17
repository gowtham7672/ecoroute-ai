import { useState } from "react";
import toast from "react-hot-toast";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Modal,
  ConfirmDialog,
  FilterBar,
  SearchInput,
  Select,
  Pagination,
} from "../components/ui";
import { Load, message } from "../hooks/data";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { AccountForm } from "./Account";

const status = (row) => <Badge>{row.isActive ? "Active" : "Inactive"}</Badge>;
const date = (row) => new Date(row.createdAt).toLocaleDateString();
export default function Directory({ workers = false }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1),
    [filters, setFilters] = useState(""),
    [version, reload] = useState(0);
  const [details, view] = useState(null),
    [target, select] = useState(null),
    [creating, create] = useState(false),
    [busy, setBusy] = useState(false);
  const url =
    "/admin/" +
    (workers ? "workers" : "users") +
    "?limit=10&page=" +
    page +
    "&" +
    filters;
  async function change() {
    setBusy(true);
    try {
      await api.patch("/admin/users/" + target.id + "/status", {
        isActive: !target.isActive,
      });
      toast.success("Account updated");
      select(null);
      reload(version + 1);
    } catch (e) {
      toast.error(message(e));
    } finally {
      setBusy(false);
    }
  }
  const columns = {
    Name: (r) => r.fullName,
    Email: (r) => r.email,
    ...(workers
      ? {
          Code: (r) => r.employeeCode,
          Ward: (r) => r.wardName,
          Availability: (r) => r.availabilityStatus,
        }
      : { Role: (r) => r.role }),
    Status: status,
    Registered: date,
    Actions: (r) => (
      <div className="flex gap-4">
        <button className="textlink" onClick={() => view(r)}>
          Details
        </button>
        {!workers && user.id !== r.id && (
          <button className="textlink" onClick={() => select(r)}>
            {r.isActive ? "Deactivate" : "Activate"}
          </button>
        )}
      </div>
    ),
  };
  function filter(e) {
    e.preventDefault();
    setPage(1);
    setFilters(
      new URLSearchParams(
        [...new FormData(e.currentTarget)].filter(([, v]) => v),
      ).toString(),
    );
  }
  function info(r) {
    return (
      <>
        <strong>{r.fullName}</strong>
        <p>
          {r.email} · {r.phone || "No phone"}
        </p>
        <p>
          {r.role} · Joined {date(r)}
        </p>
        {workers && (
          <p>
            {r.employeeCode} · {r.wardName} · {r.availabilityStatus}
          </p>
        )}
        {status(r)}
      </>
    );
  }
  return (
    <Card>
      {workers ? (
        <Button className="action mb-5" onClick={() => create(true)}>
          Create worker
        </Button>
      ) : (
        <form onSubmit={filter}>
          <FilterBar>
            <SearchInput name="search" />
            <Select label="Role" name="role">
              <option value="">All roles</option>
              {["ADMIN", "WORKER", "CITIZEN"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
            <Select label="Status" name="isActive">
              <option value="">All accounts</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </Select>
            <Button>Search</Button>
          </FilterBar>
        </form>
      )}
      <Load key={version} url={url}>
        {(rows) => (
          <>
            <DataTable columns={columns} rows={rows} />
            <Pagination
              page={page}
              setPage={setPage}
              more={rows.length === 10}
            />
          </>
        )}
      </Load>
      {details && (
        <Modal open onClose={() => view(null)} title="Account details">
          {workers ? (
            info(details)
          ) : (
            <Load url={"/admin/users/" + details.id}>{info}</Load>
          )}
        </Modal>
      )}
      {creating && (
        <Modal open title="New worker" onClose={() => create(false)}>
          <AccountForm
            mode="worker"
            done={() => {
              create(false);
              reload(version + 1);
            }}
          />
        </Modal>
      )}
      {target && (
        <ConfirmDialog
          title={target.isActive ? "Deactivate account?" : "Activate account?"}
          loading={busy}
          onConfirm={change}
          onClose={() => select(null)}
        >
          <p className="mb-4">
            {target.fullName} · {target.email}
            {target.isActive ? " will lose access immediately." : ""}
          </p>
        </ConfirmDialog>
      )}
    </Card>
  );
}
