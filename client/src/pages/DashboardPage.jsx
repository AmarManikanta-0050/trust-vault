import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileText, History, Share2, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { auditApi, documentApi, getApiErrorMessage } from "../services/api";
import {
  formatBytes,
  formatDateTime,
  getFileAccentClass,
} from "../utils/formatters";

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
      accent: "border-sky-400/25 bg-sky-500/10 text-sky-300",
    },
    {
      label: "Shared With Me",
      value: sharedDocs.length,
      icon: Share2,
      to: "/shared",
      accent: "border-emerald-400/25 bg-emerald-500/10 text-emerald-300",
    },
    {
      label: "Recent Audit Events",
      value: recentEvents.length,
      icon: History,
      to: "/audit",
      accent: "border-indigo-400/25 bg-indigo-500/10 text-indigo-300",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Workspace Summary
        </h2>

        <Link to="/documents" className="tv-btn-primary">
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
              className="tv-card group min-w-0 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/30"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {item.label}
                </span>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-4 flex items-end justify-between">
                <p className="text-3xl font-bold tracking-tight text-white">
                  {loading ? "…" : item.value}
                </p>
                <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:text-emerald-300" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="tv-card min-w-0 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
            <h2 className="text-sm font-semibold text-white">Recent Uploads</h2>
            <Link
              to="/documents"
              className="inline-flex min-h-[36px] items-center rounded-lg px-1.5 text-xs font-semibold text-emerald-300 transition hover:text-emerald-200"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-300">Loading…</p>
          ) : ownedDocs.length === 0 ? (
            <p className="mt-4 text-xs text-slate-300">
              No uploaded documents yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {ownedDocs.slice(0, 5).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${getFileAccentClass(
                        doc.extension
                      )}`}
                    >
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        title={doc.originalName}
                        className="truncate font-semibold text-slate-100"
                      >
                        {doc.originalName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        {formatBytes(doc.fileSize)} ·{" "}
                        {formatDateTime(doc.uploadedAt)}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-200">
                    {doc.extension}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tv-card min-w-0 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
            <h2 className="text-sm font-semibold text-white">
              Recent Document Activity
            </h2>
            <Link
              to="/audit"
              className="inline-flex min-h-[36px] items-center rounded-lg px-1.5 text-xs font-semibold text-emerald-300 transition hover:text-emerald-200"
            >
              Full audit log
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-300">Loading…</p>
          ) : recentEvents.length === 0 ? (
            <p className="mt-4 text-xs text-slate-300">
              No document audit events recorded yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {recentEvents.map((evt) => (
                <li
                  key={evt.eventId}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      title={`#${evt.sequence} · ${evt.action}`}
                      className="truncate font-semibold text-slate-100"
                    >
                      <span className="font-mono text-slate-300">
                        #{evt.sequence}
                      </span>{" "}
                      · {evt.action}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      {formatDateTime(evt.timestamp)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      evt.outcome === "success"
                        ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                        : evt.outcome === "denied"
                          ? "border-amber-400/30 bg-amber-500/10 text-amber-300"
                          : "border-rose-400/30 bg-rose-500/10 text-rose-300"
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
