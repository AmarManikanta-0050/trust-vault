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
      <div>
        <h1 className="text-xl font-bold text-slate-900">Audit Trail</h1>
        <p className="text-xs text-slate-500">
          Append-only SHA-256 hash-chained history for documents you own.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
            <Filter className="h-3 w-3" />
            Action
          </label>
          <select
            value={filters.action}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, action: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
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
          <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
            Outcome
          </label>
          <select
            value={filters.outcome}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, outcome: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
          >
            <option value="">All Outcomes</option>
            <option value="success">success</option>
            <option value="failure">failure</option>
            <option value="denied">denied</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
            Document
          </label>
          <select
            value={filters.documentId}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, documentId: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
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
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Recorded Events ({pagination.total})
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading audit events…</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No matching audit events found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Seq</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Current Hash (SHA-256)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {events.map((evt) => (
                  <tr key={evt.eventId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      #{evt.sequence}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDateTime(evt.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{evt.action}</p>
                      {evt.reason && (
                        <p className="text-[11px] text-slate-500">{evt.reason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {evt.actorType}
                      </span>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {evt.actorId ? truncateHash(String(evt.actorId), 10) : "anonymous"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          evt.outcome === "success"
                            ? "bg-teal-50 text-teal-700"
                            : evt.outcome === "denied"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-red-50 text-red-700"
                        }`}
                      >
                        {evt.outcome}
                      </span>
                    </td>
                    <td
                      className="px-4 py-3 font-mono text-[11px] text-slate-600"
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
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => loadAudit(pagination.page - 1)}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => loadAudit(pagination.page + 1)}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
