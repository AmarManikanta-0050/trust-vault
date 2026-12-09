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
      <h1 className="text-2xl font-bold tracking-tight text-white">
        Audit Trail
      </h1>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="tv-card grid gap-4 p-4 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Filter className="h-3 w-3" />
            Action
          </label>
          <select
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
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Outcome
          </label>
          <select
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
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Document
          </label>
          <select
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

      {/* Audit Table */}
      <div className="tv-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Recorded Events ({pagination.total})
            </h2>
          </div>
          <span className="text-[11px] font-medium text-slate-400">
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-400">Loading audit events…</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No matching audit events found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
              <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                    <td className="px-4 py-3.5 font-mono font-semibold text-white">
                      #{evt.sequence}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400">
                      {formatDateTime(evt.timestamp)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-100">
                        {evt.action}
                      </p>
                      {evt.reason && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {evt.reason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-slate-300">
                        {evt.actorType}
                      </span>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {evt.actorId
                          ? truncateHash(String(evt.actorId), 10)
                          : "anonymous"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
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
                      className="px-4 py-3.5 font-mono text-[11px] text-slate-400"
                      title={`prev: ${evt.previousHash}\ncurr: ${evt.currentHash}`}
                    >
                      {truncateHash(evt.currentHash, 18)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => loadAudit(pagination.page - 1)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => loadAudit(pagination.page + 1)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
