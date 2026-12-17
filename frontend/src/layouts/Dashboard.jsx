import { useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, PanelLeft, Leaf, ChevronDown, LogOut, X } from "lucide-react";
import toast from "react-hot-toast";
import { Avatar, PageHeader, ConfirmDialog } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { message } from "../hooks/data";

function MobileDrawer({ drawer, children }) {
  return (
    <dialog
      ref={drawer}
      className="bg-ink text-white min-h-dvh w-64 backdrop:bg-black/40"
    >
      <button
        className="absolute right-3 top-6"
        aria-label="Close navigation"
        onClick={() => drawer.current.close()}
      >
        <X />
      </button>
      {children}
    </dialog>
  );
}
function DropdownMenu({ user }) {
  const [confirm, set] = useState(false),
    [busy, wait] = useState(false);
  const menu = useRef();
  const { logout } = useAuth();
  async function exit() {
    wait(true);
    try {
      await logout();
      toast.success("Logged out");
    } catch (e) {
      toast.error(message(e));
      wait(false);
    }
  }
  return (
    <>
      <details
        ref={menu}
        className="relative ml-auto"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget))
            menu.current.open = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            menu.current.open = false;
            menu.current.firstChild.focus();
          }
        }}
      >
        <summary aria-label="Account menu" className="flex items-center gap-2">
          <Avatar name={user.fullName} />
          <span className="hidden sm:block max-w-44 truncate">
            {user.fullName}
          </span>
          <ChevronDown size={16} />
        </summary>
        <div className="absolute right-0 mt-3 w-44 bg-white border border-line shadow-lg rounded-xl p-4 stack">
          <Link to="profile" onClick={() => (menu.current.open = false)}>
            My profile
          </Link>
          <button
            className="flex gap-2"
            onClick={() => {
              menu.current.open = false;
              set(true);
            }}
          >
            <LogOut size={18} />
            Log out
          </button>
        </div>
      </details>
      {confirm && (
        <ConfirmDialog
          title="Log out of EcoRoute?"
          onConfirm={exit}
          loading={busy}
          onClose={() => set(false)}
        />
      )}
    </>
  );
}
function Breadcrumb({ role, title }) {
  return (
    <div className="text-sm text-slate-600">
      <Link className="capitalize" to="dashboard">
        {role.toLowerCase()}
      </Link>{" "}
      / {title}
    </div>
  );
}
export default function DashboardLayout({ pages }) {
  const { user } = useAuth();
  const drawer = useRef();
  const [compact, toggle] = useState(false);
  const path = useLocation()
    .pathname.split("/")
    .filter(Boolean)
    .at(-1)
    .toLowerCase();
  const title = pages[path]?.[0] ?? "Dashboard";
  function links(small) {
    return (
      <div className="p-3 grid gap-1">
        <Link
          to="/"
          className="flex gap-2 items-center font-bold text-xl p-3 mb-5"
          aria-label="EcoRoute home"
        >
          <Leaf className="text-emerald-400" />
          {!small && "EcoRoute AI"}
        </Link>
        {Object.entries(pages).map(([slug, [label, Icon]]) => (
          <NavLink
            title={label}
            aria-label={label}
            key={slug}
            to={slug}
            onClick={() => drawer.current.close()}
            className={({ isActive }) =>
              "flex gap-3 items-center rounded-lg px-3 py-3 text-sm font-medium " +
              (isActive
                ? "bg-emerald-800 text-white"
                : "text-slate-300 hover:bg-slate-800")
            }
          >
            <Icon size={20} />
            {!small && label}
          </NavLink>
        ))}
      </div>
    );
  }
  return (
    <div className="workspace flex min-h-screen">
      <aside
        aria-label="Main navigation"
        className={
          "hidden lg:block bg-ink text-white sticky top-0 h-screen overflow-auto " +
          (compact ? "w-20" : "w-60")
        }
      >
        {links(compact)}
      </aside>
      <MobileDrawer drawer={drawer}>{links(false)}</MobileDrawer>
      <div className="min-w-0 flex-1">
        <header className="relative z-10 bg-white border-b border-line flex items-center gap-4 px-4 sm:px-8 py-4">
          <button
            className="lg:hidden"
            aria-label="Open navigation"
            onClick={() => drawer.current.showModal()}
          >
            <Menu />
          </button>
          <button
            className="hidden lg:block"
            aria-label="Toggle sidebar"
            aria-expanded={!compact}
            onClick={() => toggle(!compact)}
          >
            <PanelLeft />
          </button>
          <Breadcrumb role={user.role} title={title} />
          <DropdownMenu user={user} />
        </header>
        <main className="max-w-7xl mx-auto p-4 sm:p-8">
          <PageHeader
            title={path === "dashboard" ? "Welcome, " + user.fullName : title}
          >
            <p>
              {user.role === "ADMIN"
                ? "Municipal administration"
                : user.role === "WORKER"
                  ? "Collection services"
                  : "Citizen services"}
            </p>
          </PageHeader>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
