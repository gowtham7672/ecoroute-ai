import { LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";
export function Button({ href, ...props }) {
  const Tag = href ? "a" : "button";
  return <Tag href={href} className="action" {...props} />;
}
export function Input({ label, ...props }) {
  return (
    <label className="grid gap-2">
      {label}
      <input className="rounded-lg border border-slate-300 p-3" {...props} />
    </label>
  );
}
export function Card({ children }) {
  return (
    <div className="rounded-2xl bg-white border border-line p-6 shadow-sm">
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
      className="m-auto rounded-xl p-6 backdrop:bg-black/40"
    >
      <h2>{title}</h2>
      {children}
      <form method="dialog">
        <Button>Close</Button>
      </form>
    </dialog>
  );
}
