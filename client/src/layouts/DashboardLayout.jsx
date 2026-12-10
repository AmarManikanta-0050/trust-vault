import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Share2,
  ShieldAlert,
  X,
} from "lucide-react";
import { TrustVaultLogo } from "../components/TrustVaultLogo";
import { useAuth } from "../context/AuthContext";

const STATIC_PAGE_TITLES = {
  "/documents": "My Documents",
  "/shared": "Shared With Me",
  "/audit": "Audit Trail",
  "/admin": "Admin Security Console",
};

function getPageTitle(pathname, user) {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  if (normalizedPath === "/dashboard" || normalizedPath === "/") {
    const displayName = user?.fullName || user?.username;
    return displayName ? `Welcome back, ${displayName}` : "Dashboard";
  }
  return STATIC_PAGE_TITLES[normalizedPath] || "TrustVault";
}

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const pageTitle = getPageTitle(location.pathname, user);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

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

  const renderBrand = () => <TrustVaultLogo size="md" />;

  const renderNavLinks = (onNavigate) => (
    <nav aria-label="Primary workspace navigation" className="space-y-1.5 px-3 py-5">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "border border-emerald-400/35 bg-gradient-to-r from-emerald-500/25 via-emerald-500/10 to-transparent text-white shadow-[0_0_24px_-6px_rgba(52,211,153,0.45)]"
                  : "border border-transparent text-slate-300 hover:bg-white/[0.04] hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4 w-4 shrink-0 transition ${
                    isActive
                      ? "text-emerald-300"
                      : "text-slate-400 group-hover:text-emerald-300"
                  }`}
                />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const renderUserCard = () => (
    <div className="border-t border-white/[0.06] p-4">
      <div className="tv-card p-3.5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/15 text-sm font-bold text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.2)]">
            {userInitial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white" title={user?.fullName}>
              {user?.fullName}
            </p>
            <p className="truncate text-[11px] text-slate-300" title={`@${user?.username}`}>
              @{user?.username}
            </p>
            {user?.email && (
              <p
                className="mt-0.5 break-all text-[11px] leading-snug text-slate-400"
                title={user.email}
              >
                {user.email}
              </p>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200">
            {user?.accountRole}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              user?.accountStatus === "active"
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-400/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                user?.accountStatus === "active"
                  ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
                  : "bg-rose-400"
              }`}
            />
            {user?.accountStatus === "active" ? "Active" : user?.accountStatus}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/[0.06] px-3 py-2 text-xs font-semibold text-rose-200 transition hover:border-rose-400/55 hover:bg-rose-500/15 hover:text-white"
      >
        <LogOut className="h-3.5 w-3.5" />
        Sign Out
      </button>
    </div>
  );

  return (
    <div className="tv-grid-bg relative flex min-h-screen overflow-x-clip text-slate-100">
      <a
        href="#workspace-main"
        className="sr-only z-50 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.06] bg-[#070B12]/90 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center border-b border-white/[0.06] px-5">
          {renderBrand()}
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>

        {renderUserCard()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation drawer"
          className="fixed inset-0 z-40 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-white/[0.08] bg-[#070B12] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/[0.06] px-4">
              {renderBrand()}
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#060A11]/75 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-slate-200 transition hover:bg-white/[0.08] hover:text-white lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1
              title={pageTitle}
              className="truncate text-lg font-bold tracking-tight text-white sm:text-xl"
            >
              {pageTitle}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span
              title={user?.email}
              className="hidden max-w-[180px] min-w-0 items-center gap-2 rounded-full border border-white/15 bg-[#0B121D]/90 px-3.5 py-1.5 text-xs font-medium text-slate-200 shadow-sm sm:inline-flex md:max-w-[260px] lg:max-w-[320px]"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
              />
              <span className="min-w-0 truncate">{user?.email}</span>
            </span>
          </div>
        </header>

        <main
          id="workspace-main"
          className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-7"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
