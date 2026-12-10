import { useCallback, useEffect, useState } from "react";
import { Filter, History } from "lucide-react";
import { auditApi, documentApi, getApiErrorMessage } from "../services/api";
import { formatDateTime, truncateHash } from "../utils/formatters";

const AUDIT_ACTIONS = [
  "DOCUMENT_UPLOAD",
  "DOCUMENT_SHARE",
  "SHARE_PERMISSION_CHANGE",
  "SHARE_REVOKE",
  "DOCUMENT_PREVIEW",
  "DOCUMENT_DOWNLOAD",
  "DOCUMENT_DELETE",
  "ACCESS_DENIED",
  "ADMIN_DOCUMENT_SHARE",
  "ADMIN_DOCUMENT_REVOKE",
  "ADMIN_DOCUMENT_DELETE",
];

export function AuditTrailPage() {
  const [events, setEvents] = useState([]);
  const [ownedDocs, setOwnedDocs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [filters, setFilters] = useState({
    action: "",
    outcome: "",
    documentId: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    documentApi
      .listOwned()
      .then((res) => setOwnedDocs(res?.data?.documents || []))
      .catch(() => {});
  }, []);

  const loadAudit = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError("");
      try {
        const params = { page, limit: 20 };
        if (filters.action) params.action = filters.action;
        if (filters.outcome) params.outcome = filters.outcome;
        if (filters.documentId) params.documentId = filters.documentId;

        const res = await auditApi.myDocuments(params);
        setEvents(res?.data?.events || []);
        setPagination(
          res?.data?.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 }
        );
      } catch (err) {
        setError(
          getApiErrorMessage(err, "Unable to load your document audit trail.")
        );
      } finally {
        setLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    loadAudit(1);
  }, [loadAudit]);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="tv-card grid gap-4 p-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="audit-filter-action"
            className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300"
          >
            <Filter className="h-3 w-3" />
            Action
          </label>
          <select
            id="audit-filter-action"
            value={filters.action}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, action: e.target.value }))
            }
            className="tv-select w-full"
          >
            <option value="">All Actions</option>
            {AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="audit-filter-outcome"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
          >
            Outcome
          </label>
          <select
            id="audit-filter-outcome"
            value={filters.outcome}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, outcome: e.target.value }))
            }
            className="tv-select w-full"
          >
            <option value="">All Outcomes</option>
            <option value="success">success</option>
            <option value="failure">failure</option>
            <option value="denied">denied</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="audit-filter-document"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-300"
          >
            Document
          </label>
          <select
            id="audit-filter-document"
            value={filters.documentId}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, documentId: e.target.value }))
            }
            className="tv-select w-full"
          >
            <option value="">All Owned Documents</option>
            {ownedDocs.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.originalName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Container */}
      <div className="tv-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Recorded Events ({pagination.total})
            </h2>
          </div>
          <span className="text-xs font-medium text-slate-300">
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-300">Loading audit events…</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-300">
            No matching audit events found.
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {events.map((evt) => (
                <article key={evt.eventId} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words [overflow-wrap:anywhere] font-semibold text-white">
                        <span className="font-mono text-emerald-300">
                          #{evt.sequence}
                        </span>{" "}
                        · {evt.action}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        {formatDateTime(evt.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                        evt.outcome === "success"
                          ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                          : evt.outcome === "denied"
                            ? "bg-amber-500/10 text-amber-300 ring-amber-500/25"
                            : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
                      }`}
                    >
                      {evt.outcome}
                    </span>
                  </div>

                  {evt.reason && (
                    <p className="break-words text-[11px] text-slate-300">
                      {evt.reason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px]">
                    <span className="text-slate-300">
                      {evt.actorType} ·{" "}
                      <span className="font-mono">
                        {evt.actorId
                          ? truncateHash(String(evt.actorId), 10)
                          : "anonymous"}
                      </span>
                    </span>
                    <span
                      className="break-all font-mono text-slate-300"
                      title={`prev: ${evt.previousHash}\ncurr: ${evt.currentHash}`}
                    >
                      {truncateHash(evt.currentHash, 14)}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
                <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <tr>
                    <th className="px-4 py-3.5">Seq</th>
                    <th className="px-4 py-3.5">Timestamp</th>
                    <th className="px-4 py-3.5">Action</th>
                    <th className="px-4 py-3.5">Actor</th>
                    <th className="px-4 py-3.5">Outcome</th>
                    <th className="px-4 py-3.5">Current Hash (SHA-256)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {events.map((evt) => (
                    <tr
                      key={evt.eventId}
                      className="transition hover:bg-white/[0.03]"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono font-semibold text-white">
                        #{evt.sequence}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-300">
                        {formatDateTime(evt.timestamp)}
                      </td>
                      <td className="max-w-[260px] px-4 py-3.5">
                        <p className="break-words [overflow-wrap:anywhere] font-semibold text-slate-100">
                          {evt.action}
                        </p>
                        {evt.reason && (
                          <p className="mt-0.5 break-words text-[11px] text-slate-300">
                            {evt.reason}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span className="rounded-md border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-slate-200">
                          {evt.actorType}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-slate-300">
                          {evt.actorId
                            ? truncateHash(String(evt.actorId), 10)
                            : "anonymous"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                            evt.outcome === "success"
                              ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                              : evt.outcome === "denied"
                                ? "bg-amber-500/10 text-amber-300 ring-amber-500/25"
                                : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
                          }`}
                        >
                          {evt.outcome}
                        </span>
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-slate-300"
                        title={`prev: ${evt.previousHash}\ncurr: ${evt.currentHash}`}
                      >
                        {truncateHash(evt.currentHash, 18)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => loadAudit(pagination.page - 1)}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => loadAudit(pagination.page + 1)}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
