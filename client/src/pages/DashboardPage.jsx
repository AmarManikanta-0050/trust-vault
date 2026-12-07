import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, History, Share2, Upload } from "lucide-react";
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

        if (user?.emailVerified) {
          try {
            const auditRes = await auditApi.myDocuments({ limit: 5, page: 1 });
            if (active) {
              setRecentEvents(auditRes?.data?.events || []);
            }
          } catch {
            if (active) setRecentEvents([]);
          }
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
      accent: "bg-sky-50 text-sky-700",
    },
    {
      label: "Shared With Me",
      value: sharedDocs.length,
      icon: Share2,
      to: "/shared",
      accent: "bg-teal-50 text-teal-700",
    },
    {
      label: "Recent Audit Events",
      value: recentEvents.length,
      icon: History,
      to: "/audit",
      accent: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Welcome back, {user?.fullName}
          </h1>
          <p className="text-xs text-slate-500">
            Private vault summary and recent security activity
          </p>
        </div>

        <Link
          to="/documents"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Document
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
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
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {item.label}
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {loading ? "…" : item.value}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Uploads
            </h2>
            <Link
              to="/documents"
              className="text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-500">Loading…</p>
          ) : ownedDocs.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No uploaded documents yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {ownedDocs.slice(0, 5).map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-slate-900">
                      {doc.originalName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatBytes(doc.fileSize)} ·{" "}
                      {formatDateTime(doc.uploadedAt)}
                    </p>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                    {doc.extension}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Document Activity
            </h2>
            <Link
              to="/audit"
              className="text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Full audit log
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-xs text-slate-500">Loading…</p>
          ) : recentEvents.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              {user?.emailVerified
                ? "No document audit events recorded yet."
                : "Audit history becomes visible once your account is verified."}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentEvents.map((evt) => (
                <li
                  key={evt.eventId}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-slate-900">
                      #{evt.sequence} · {evt.action}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatDateTime(evt.timestamp)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      evt.outcome === "success"
                        ? "bg-teal-50 text-teal-700"
                        : "bg-red-50 text-red-700"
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
