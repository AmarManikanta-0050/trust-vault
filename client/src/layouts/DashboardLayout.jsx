import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/documents", label: "My Documents", icon: FileText },
    { to: "/shared", label: "Shared With Me", icon: Share2 },
    { to: "/audit", label: "Audit Trail", icon: History },
  ];

  if (user?.accountRole === "admin") {
    navItems.push({
      to: "/admin",
      label: "Admin Console",
      icon: ShieldAlert,
    });
  }

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const userInitial = (user?.fullName || user?.username || "U")
    .charAt(0)
    .toUpperCase();

  const renderNavLinks = (onNavigate) => (
    <nav className="space-y-1.5 px-3 py-5">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/20 shadow-sm"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0 transition group-hover:text-emerald-300" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  const renderUserCard = () => (
    <div className="border-t border-white/[0.07] p-4">
      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-xs font-bold text-emerald-300 ring-1 ring-inset ring-emerald-400/25">
            {userInitial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {user?.fullName}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              @{user?.username}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300 ring-1 ring-inset ring-sky-500/25">
            {user?.accountRole}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
              user?.accountStatus === "active"
                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
            }`}
          >
            {user?.accountStatus === "active" ? "Active" : user?.accountStatus}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign Out
      </button>
    </div>
  );

  return (
    <div className="relative flex min-h-screen bg-[#06090F] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#0A0F1A]/95 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/[0.07] px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-sm font-bold tracking-tight text-white">
            TrustVault
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>

        {renderUserCard()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 flex w-64 flex-col border-r border-white/[0.08] bg-[#0A0F1A] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/[0.07] px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-white">TrustVault</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
            {renderUserCard()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.07] bg-[#06090F]/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-slate-300 transition hover:bg-white/[0.08] hover:text-white lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs font-medium text-slate-300 sm:inline-flex">
              {user?.email}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
