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
      setNotice(`User @${targetUser.username} is now ${nextStatus}.`);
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
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white">
            <ShieldAlert className="h-6 w-6 text-sky-400" />
            Admin Security Console
          </h1>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
            Metadata &amp; Governance Only
          </span>
        </div>

        <button
          type="button"
          onClick={handleVerifyChain}
          disabled={verifying}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-300 disabled:opacity-60"
        >
          <ShieldCheck className="h-4 w-4" />
          {verifying ? "Verifying Chain…" : "Verify Audit Chain Integrity"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {verification && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 backdrop-blur-xl ${
            verification.valid
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
              : "border-rose-500/30 bg-rose-500/10 text-rose-100"
          }`}
        >
          {verification.valid ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          ) : (
            <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
          )}
          <div className="text-xs">
            <p className="font-bold">
              {verification.valid
                ? "PASS — Audit Hash Chain Verified"
                : "FAIL — Audit Chain Tampering Detected"}
            </p>
            <p className="mt-1 text-slate-300">
              Total events checked:{" "}
              <strong className="text-white">{verification.totalEvents}</strong>{" "}
              · Broken at sequence:{" "}
              <strong className="text-white">
                {verification.brokenAtSequence ?? "None"}
              </strong>
            </p>
          </div>
        </div>
      )}

      {/* User Management */}
      <section className="tv-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-4">
          <Users className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-white">
            User Management ({users.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-5 text-xs text-slate-400">Loading users…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
              <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-4 py-3.5">Role</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const isActive = u.accountStatus === "active";
                  return (
                    <tr
                      key={u.id}
                      className="transition hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-100">
                          {u.fullName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          @{u.username} · {u.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {u.accountRole}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                            isActive
                              ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                              : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf && isActive}
                          onClick={() => handleToggleUserStatus(u)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                            isActive
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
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
      <section className="tv-card p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          Exceptional Document Controls (Mandatory Reason)
        </h2>

        <form
          onSubmit={handleExceptionalSubmit}
          className="mt-4 grid gap-3.5 sm:grid-cols-2"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-300">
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
              className="tv-select mt-1.5 w-full"
            >
              <option value="share">Exceptional Share</option>
              <option value="revoke">Exceptional Revoke</option>
              <option value="delete">Exceptional Soft-Delete</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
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
              className="tv-input mt-1.5 py-2 font-mono text-xs"
            />
          </div>

          {exceptionalForm.operation === "share" && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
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
                  className="tv-input mt-1.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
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
                  className="tv-select mt-1.5 w-full"
                >
                  <option value="view">view</option>
                  <option value="download">download</option>
                </select>
              </div>
            </>
          )}

          {exceptionalForm.operation === "revoke" && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300">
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
                className="tv-input mt-1.5 py-2 font-mono text-xs"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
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
              className="tv-input mt-1.5 py-2 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submittingAction}
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-60"
            >
              {submittingAction
                ? "Executing…"
                : "Execute Audited Admin Action"}
            </button>
          </div>
        </form>
      </section>

      {/* Global Security Audit Log */}
      <section className="tv-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-white">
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
              className="tv-input w-40 py-1.5 text-xs"
            />
            <select
              value={auditFilters.outcome}
              onChange={(e) =>
                setAuditFilters((prev) => ({ ...prev, outcome: e.target.value }))
              }
              className="tv-select py-1.5 text-xs"
            >
              <option value="">All outcomes</option>
              <option value="success">success</option>
              <option value="failure">failure</option>
              <option value="denied">denied</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
            <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3.5">Seq</th>
                <th className="px-4 py-3.5">Timestamp</th>
                <th className="px-4 py-3.5">Action / Reason</th>
                <th className="px-4 py-3.5">Actor</th>
                <th className="px-4 py-3.5">Outcome</th>
                <th className="px-4 py-3.5">Hash</th>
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
                    <p className="font-semibold text-slate-100">{evt.action}</p>
                    {evt.reason && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {evt.reason}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-slate-400">
                    {evt.actorType} ·{" "}
                    <span className="font-mono text-[11px] text-slate-300">
                      {evt.actorId ? truncateHash(String(evt.actorId), 10) : "anon"}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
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
                  <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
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
