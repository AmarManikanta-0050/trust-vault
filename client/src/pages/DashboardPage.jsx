import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileText, History, Share2, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { auditApi, documentApi, getApiErrorMessage } from "../services/api";
import { formatBytes, formatDateTime } from "../utils/formatters";

export function DashboardPage() {
  const { user } = useAuth();
  const [ownedDocs, setOwnedDocs] = useState([]);
  const [sharedDocs, setSharedDocs] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      setLoading(true);
      setError("");
      try {
        const [ownedRes, sharedRes] = await Promise.all([
          documentApi.listOwned(),
          documentApi.listShared(),
        ]);

        if (!active) return;
        setOwnedDocs(ownedRes?.data?.documents || []);
        setSharedDocs(sharedRes?.data?.documents || []);

        try {
          const auditRes = await auditApi.myDocuments({ limit: 5, page: 1 });
          if (active) {
            setRecentEvents(auditRes?.data?.events || []);
          }
        } catch {
          if (active) setRecentEvents([]);
        }
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, "Unable to load dashboard summary."));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDashboard();
    return () => {
      active = false;
    };
  }, [user]);

  const stats = [
    {
      label: "Owned Documents",
      value: ownedDocs.length,
      icon: FileText,
      to: "/documents",
      accent: "bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/25",
    },
    {
      label: "Shared With Me",
      value: sharedDocs.length,
      icon: Share2,
      to: "/shared",
      accent:
        "bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/25",
    },
    {
      label: "Recent Audit Events",
      value: recentEvents.length,
      icon: History,
      to: "/audit",
      accent:
        "bg-white/[0.06] text-slate-200 ring-1 ring-inset ring-white/[0.12]",
    },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Welcome back, {user?.fullName}
        </h1>

        <Link
          to="/documents"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-300"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Document
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className="tv-card group p-5 transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.16]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  {item.label}
                </span>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-4 flex items-end justify-between">
                <p className="text-3xl font-bold tracking-tight text-white">
                  {loading ? "…" : item.value}
                </p>
                <ArrowUpRight className="h-4 w-4 text-slate-500 transition group-hover:text-emerald-300" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="tv-card p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5">
            <h2 className="text-sm font-semibold text-white">Recent Uploads</h2>
            <Link
              to="/documents"
              className="text-xs font-semibold text-emerald-300 transition hover:text-emerald-200"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-400">Loading…</p>
          ) : ownedDocs.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              No uploaded documents yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {ownedDocs.slice(0, 5).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between py-3 text-xs"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-slate-100">
                      {doc.originalName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatBytes(doc.fileSize)} ·{" "}
                      {formatDateTime(doc.uploadedAt)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium uppercase text-slate-300">
                    {doc.extension}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tv-card p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5">
            <h2 className="text-sm font-semibold text-white">
              Recent Document Activity
            </h2>
            <Link
              to="/audit"
              className="text-xs font-semibold text-emerald-300 transition hover:text-emerald-200"
            >
              Full audit log
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-400">Loading…</p>
          ) : recentEvents.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              No document audit events recorded yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {recentEvents.map((evt) => (
                <li
                  key={evt.eventId}
                  className="flex items-center justify-between py-3 text-xs"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-slate-100">
                      <span className="font-mono text-slate-400">
                        #{evt.sequence}
                      </span>{" "}
                      · {evt.action}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTime(evt.timestamp)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                      evt.outcome === "success"
                        ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                        : evt.outcome === "denied"
                          ? "bg-amber-500/10 text-amber-300 ring-amber-500/25"
                          : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
                    }`}
                  >
                    {evt.outcome}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
