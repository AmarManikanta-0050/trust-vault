import { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { adminApi, getApiErrorMessage } from "../services/api";
import { formatDateTime, truncateHash } from "../utils/formatters";

export function AdminConsolePage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [verification, setVerification] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [auditFilters, setAuditFilters] = useState({
    action: "",
    outcome: "",
  });

  const [exceptionalForm, setExceptionalForm] = useState({
    operation: "share",
    documentId: "",
    recipientIdentifier: "",
    permission: "view",
    shareId: "",
    reason: "",
  });
  const [submittingAction, setSubmittingAction] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const auditParams = { limit: 25 };
      if (auditFilters.action.trim()) {
        auditParams.action = auditFilters.action.trim();
      }
      if (auditFilters.outcome) {
        auditParams.outcome = auditFilters.outcome;
      }

      const [usersRes, auditRes] = await Promise.all([
        adminApi.listUsers({ limit: 50 }),
        adminApi.listAudit(auditParams),
      ]);

      setUsers(usersRes?.data?.users || []);
      setEvents(auditRes?.data?.events || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load admin console data."));
    } finally {
      setLoading(false);
    }
  }, [auditFilters]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleVerifyChain = async () => {
    setVerifying(true);
    setError("");
    try {
      const res = await adminApi.verifyAuditChain();
      setVerification(res?.data || null);
    } catch (err) {
      setError(getApiErrorMessage(err, "Audit chain verification failed."));
    } finally {
      setVerifying(false);
    }
  };

  const handleToggleUserStatus = async (targetUser) => {
    const nextStatus =
      targetUser.accountStatus === "active" ? "disabled" : "active";
    setError("");
    setNotice("");
    try {
      await adminApi.updateUserStatus(targetUser.id, {
        status: nextStatus,
        reason: `Admin status change to ${nextStatus}`,
      });
      setNotice(
        `User @${targetUser.username} is now ${nextStatus}.`
      );
      await loadAdminData();
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to update user status."));
    }
  };

  const handleExceptionalSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    const trimmedReason = exceptionalForm.reason.trim();
    if (!trimmedReason) {
      setError("A non-empty administrative reason is required.");
      return;
    }

    if (!exceptionalForm.documentId.trim()) {
      setError("Target Document ID is required.");
      return;
    }

    setSubmittingAction(true);
    try {
      const docId = exceptionalForm.documentId.trim();
      if (exceptionalForm.operation === "share") {
        await adminApi.shareDocument(docId, {
          email: exceptionalForm.recipientIdentifier.trim(),
          permission: exceptionalForm.permission,
          reason: trimmedReason,
        });
        setNotice("Exceptional admin share recorded.");
      } else if (exceptionalForm.operation === "revoke") {
        await adminApi.revokeDocumentShare(docId, {
          shareId: exceptionalForm.shareId.trim(),
          reason: trimmedReason,
        });
        setNotice("Exceptional admin share revocation recorded.");
      } else {
        await adminApi.deleteDocument(docId, { reason: trimmedReason });
        setNotice("Exceptional admin document soft-deletion recorded.");
      }

      setExceptionalForm((prev) => ({ ...prev, reason: "" }));
      await loadAdminData();
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Administrative document action failed.")
      );
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <ShieldAlert className="h-5 w-5 text-sky-600" />
            Admin Security Console
          </h1>
          <p className="text-xs text-slate-500">
            User governance, global audit monitoring, chain verification, and
            reasoned exceptions. Content preview/download is intentionally
            disabled for administrators.
          </p>
        </div>

        <button
          type="button"
          onClick={handleVerifyChain}
          disabled={verifying}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          <ShieldCheck className="h-4 w-4 text-teal-400" />
          {verifying ? "Verifying Chain…" : "Verify Audit Chain Integrity"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-800">
          {notice}
        </div>
      )}

      {verification && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 ${
            verification.valid
              ? "border-teal-200 bg-teal-50 text-teal-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {verification.valid ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
          ) : (
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          )}
          <div className="text-xs">
            <p className="font-bold">
              {verification.valid
                ? "PASS — Audit Hash Chain Verified"
                : "FAIL — Audit Chain Tampering Detected"}
            </p>
            <p className="mt-1">
              Total events checked: <strong>{verification.totalEvents}</strong>{" "}
              · Broken at sequence:{" "}
              <strong>
                {verification.brokenAtSequence ?? "None"}
              </strong>
            </p>
          </div>
        </div>
      )}

      {/* User Management */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5">
          <Users className="h-4 w-4 text-sky-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            User Management ({users.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-5 text-xs text-slate-500">Loading users…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Verified</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const isActive = u.accountStatus === "active";
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">
                          {u.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          @{u.username} · {u.email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium">
                          {u.accountRole}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {u.emailVerified ? "Verified" : "Unverified"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isActive
                              ? "bg-teal-50 text-teal-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf && isActive}
                          onClick={() => handleToggleUserStatus(u)}
                          className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            isActive
                              ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                              : "border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100"
                          }`}
                        >
                          {isActive ? "Disable" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Exceptional Reasoned Document Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Exceptional Document Controls (Mandatory Reason)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Every administrative share, revoke, or soft-delete requires an explicit
          audit reason and does not grant file content preview or download.
        </p>

        <form
          onSubmit={handleExceptionalSubmit}
          className="mt-4 grid gap-3 sm:grid-cols-2"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Operation
            </label>
            <select
              value={exceptionalForm.operation}
              onChange={(e) =>
                setExceptionalForm((prev) => ({
                  ...prev,
                  operation: e.target.value,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            >
              <option value="share">Exceptional Share</option>
              <option value="revoke">Exceptional Revoke</option>
              <option value="delete">Exceptional Soft-Delete</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Document ID
            </label>
            <input
              type="text"
              required
              value={exceptionalForm.documentId}
              onChange={(e) =>
                setExceptionalForm((prev) => ({
                  ...prev,
                  documentId: e.target.value,
                }))
              }
              placeholder="24-char MongoDB Document ObjectId"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {exceptionalForm.operation === "share" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Recipient Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={exceptionalForm.recipientIdentifier}
                  onChange={(e) =>
                    setExceptionalForm((prev) => ({
                      ...prev,
                      recipientIdentifier: e.target.value,
                    }))
                  }
                  placeholder="recipient@company.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Permission
                </label>
                <select
                  value={exceptionalForm.permission}
                  onChange={(e) =>
                    setExceptionalForm((prev) => ({
                      ...prev,
                      permission: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  <option value="view">view</option>
                  <option value="download">download</option>
                </select>
              </div>
            </>
          )}

          {exceptionalForm.operation === "revoke" && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Share ID
              </label>
              <input
                type="text"
                required
                value={exceptionalForm.shareId}
                onChange={(e) =>
                  setExceptionalForm((prev) => ({
                    ...prev,
                    shareId: e.target.value,
                  }))
                }
                placeholder="24-char MongoDB Share ObjectId"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Mandatory Administrative Reason
            </label>
            <input
              type="text"
              required
              value={exceptionalForm.reason}
              onChange={(e) =>
                setExceptionalForm((prev) => ({
                  ...prev,
                  reason: e.target.value,
                }))
              }
              placeholder="e.g., Security incident containment #INC-204"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submittingAction}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {submittingAction
                ? "Executing…"
                : "Execute Audited Admin Action"}
            </button>
          </div>
        </form>
      </section>

      {/* Global Security Audit Log */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Global Security Audit Log ({events.length})
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={auditFilters.action}
              onChange={(e) =>
                setAuditFilters((prev) => ({ ...prev, action: e.target.value }))
              }
              placeholder="Filter action…"
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs focus:border-sky-600 focus:outline-none"
            />
            <select
              value={auditFilters.outcome}
              onChange={(e) =>
                setAuditFilters((prev) => ({ ...prev, outcome: e.target.value }))
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-sky-600 focus:outline-none"
            >
              <option value="">All outcomes</option>
              <option value="success">success</option>
              <option value="failure">failure</option>
              <option value="denied">denied</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Seq</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action / Reason</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Hash</th>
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
                  <td className="px-4 py-3 text-slate-600">
                    {evt.actorType} ·{" "}
                    <span className="font-mono text-[11px]">
                      {evt.actorId ? truncateHash(String(evt.actorId), 10) : "anon"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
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
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                    {truncateHash(evt.currentHash, 16)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
