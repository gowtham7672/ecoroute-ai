import { LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";
export function Button({ href, loading, disabled, children, ...props }) {
  const Tag = href ? "a" : "button";
  return (
    <Tag
      href={disabled || loading ? undefined : href}
      disabled={disabled || loading}
      aria-busy={loading}
      className="action"
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </Tag>
  );
}
export function Input({ label, as: Control = "input", error, ...props }) {
  return (
    <label className="grid gap-2">
      {label}
      <Control
        aria-invalid={!!error}
        className="rounded-lg border border-slate-300 p-3"
        {...props}
      />
      {error && <ErrorState>{error}</ErrorState>}
    </label>
  );
}
export function Card({ children }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white border border-line p-6 shadow-sm">
      {children}
    </div>
  );
}
export function Badge({ children }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-primary">
      {children}
    </span>
  );
}
export function Spinner() {
  return (
    <LoaderCircle
      role="status"
      aria-label="Loading"
      className="motion-safe:animate-spin"
    />
  );
}
export function Skeleton() {
  return (
    <div
      aria-hidden
      className="h-6 bg-slate-200 rounded motion-safe:animate-pulse"
    />
  );
}
export function EmptyState({ children }) {
  return <p className="text-center p-8">{children}</p>;
}
export function ErrorState({ children }) {
  return (
    <div role="alert" className="text-red-800">
      {children}
    </div>
  );
}
export function PageHeader({ title, children }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-bold mb-2">{title}</h1>
      {children}
    </header>
  );
}
export function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (open) ref.current.showModal();
    else ref.current.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="w-md max-w-[94vw] m-auto rounded-xl p-6 backdrop:bg-black/40"
    >
      <h2>{title}</h2>
      {children}
      <form method="dialog" className="mt-4">
        <Button className="status">Close</Button>
      </form>
    </dialog>
  );
}

export { Spinner as LoadingSpinner };
export const Select = (props) => <Input as="select" {...props} />;
export const Textarea = (props) => <Input as="textarea" {...props} />;
export const SearchInput = (props) => (
  <Input type="search" label="Name or email" maxLength={120} {...props} />
);
export const FilterBar = ({ children }) => (
  <div className="flex flex-wrap gap-3 items-end mb-5">{children}</div>
);
export const Avatar = ({ name }) => (
  <span className="rounded-full bg-emerald-100 text-primary p-2 font-bold">
    {Array.from(name)[0].toUpperCase()}
  </span>
);
export const Tooltip = ({ children, text }) => (
  <span className="relative group">
    {children}
    <span
      role="tooltip"
      className="absolute left-full top-0 bg-ink p-2 hidden group-hover:block group-focus-within:block whitespace-nowrap"
    >
      {text}
    </span>
  </span>
);
export const ProgressBar = ({ value, label = "Fill level" }) => (
  <progress
    className="w-20 accent-primary"
    aria-label={label}
    value={value}
    max="100"
  />
);
export const StatCard = ({ title, value, children }) => (
  <Card>
    <p>{title}</p>
    <strong className="block text-3xl text-primary my-2">{value}</strong>
    {children}
  </Card>
);
export function Pagination({ page, setPage, more }) {
  return (
    <div className="flex flex-wrap items-center gap-3 mt-4">
      <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Previous
      </Button>
      Page {page}
      <Button
        disabled={!more || page >= 100000}
        onClick={() => setPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
export function DataTable({ columns, rows }) {
  return rows.length ? (
    <div className="overflow-auto" tabIndex={0}>
      <table className="w-full text-left text-sm whitespace-nowrap">
        <thead>
          <tr>
            {Object.keys(columns).map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {Object.entries(columns).map(([k, render]) => (
                <td key={k}>{render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <EmptyState>No matching records on this page.</EmptyState>
  );
}
export function ConfirmDialog({
  title,
  onClose,
  onConfirm,
  loading,
  children,
}) {
  return (
    <Modal open title={title} onClose={onClose}>
      {children}
      <Button loading={loading} onClick={onConfirm}>
        Confirm
      </Button>
    </Modal>
  );
}
