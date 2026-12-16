import { Menu } from "lucide-react";
import { useState } from "react";
export function Sidebar({ open, children }) {
  return (
    <aside
      id="sidebar"
      className={
        (open ? "block" : "hidden") +
        " md:block bg-primary text-white p-6 md:w-64"
      }
    >
      {children}
    </aside>
  );
}
export function TopNav({ open, toggle, title }) {
  return (
    <header className="flex items-center gap-4 p-5 bg-white border-b border-line">
      <button
        className="md:hidden"
        aria-label="Toggle navigation"
        aria-expanded={open}
        aria-controls="sidebar"
        onClick={toggle}
      >
        <Menu />
      </button>
      {title}
    </header>
  );
}
export default function Dashboard({ navigation, title, children }) {
  const [open, set] = useState(false);
  return (
    <div className="md:flex min-h-screen">
      <Sidebar open={open}>{navigation}</Sidebar>
      <div className="flex-1 min-w-0">
        <TopNav open={open} toggle={() => set(!open)} title={title} />
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}
