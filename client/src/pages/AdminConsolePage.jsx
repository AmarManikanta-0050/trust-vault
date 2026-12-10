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
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300">
          <ShieldAlert className="h-3.5 w-3.5 text-sky-400" />
          Metadata &amp; Governance Only
        </span>

        <button
          type="button"
          onClick={handleVerifyChain}
          disabled={verifying}
          className="tv-btn-primary"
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
          <div className="p-5 text-xs text-slate-300">Loading users…</div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const isActive = u.accountStatus === "active";
                return (
                  <article key={u.id} className="space-y-2.5 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-white">
                          {u.fullName}
                        </p>
                        <p className="break-all text-[11px] text-slate-300">
                          @{u.username} · {u.email}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          isActive
                            ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                            : "bg-rose-500/10 text-rose-300 ring-rose-500/25"
                        }`}
                      >
                        {u.accountStatus}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-200">
                        Role: {u.accountRole}
                      </span>
                      <button
                        type="button"
                        disabled={isSelf && isActive}
                        onClick={() => handleToggleUserStatus(u)}
                        className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          isActive
                            ? "border-rose-500/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                            : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                        }`}
                      >
                        {isActive ? "Disable" : "Activate"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
                <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-300">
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
                        <td className="max-w-[280px] px-5 py-3.5">
                          <p className="truncate font-semibold text-slate-100">
                            {u.fullName}
                          </p>
                          <p className="break-all text-[11px] text-slate-300">
                            @{u.username} · {u.email}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-200">
                            {u.accountRole}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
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
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={isSelf && isActive}
                            onClick={() => handleToggleUserStatus(u)}
                            className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                              isActive
                                ? "border-rose-500/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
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
          </>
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
            <label
              htmlFor="admin-op-select"
              className="block text-xs font-semibold text-slate-200"
            >
              Operation
            </label>
            <select
              id="admin-op-select"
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
            <label
              htmlFor="admin-doc-id"
              className="block text-xs font-semibold text-slate-200"
            >
              Document ID
            </label>
            <input
              id="admin-doc-id"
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
                <label
                  htmlFor="admin-recipient-input"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Recipient Email or Username
                </label>
                <input
                  id="admin-recipient-input"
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
                <label
                  htmlFor="admin-permission-select"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Permission
                </label>
                <select
                  id="admin-permission-select"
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
              <label
                htmlFor="admin-share-id"
                className="block text-xs font-semibold text-slate-200"
              >
                Share ID
              </label>
              <input
                id="admin-share-id"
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
            <label
              htmlFor="admin-reason-input"
              className="block text-xs font-semibold text-slate-200"
            >
              Mandatory Administrative Reason
            </label>
            <input
              id="admin-reason-input"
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
              className="min-h-[44px] rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-60"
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
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="Filter global audit events by action"
              value={auditFilters.action}
              onChange={(e) =>
                setAuditFilters((prev) => ({ ...prev, action: e.target.value }))
              }
              placeholder="Filter action…"
              className="tv-input min-h-[40px] w-full py-1.5 text-xs sm:w-44"
            />
            <select
              aria-label="Filter global audit events by outcome"
              value={auditFilters.outcome}
              onChange={(e) =>
                setAuditFilters((prev) => ({ ...prev, outcome: e.target.value }))
              }
              className="tv-select min-h-[40px] py-1.5 text-xs"
            >
              <option value="">All outcomes</option>
              <option value="success">success</option>
              <option value="failure">failure</option>
              <option value="denied">denied</option>
            </select>
          </div>
        </div>

        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-300">
            No matching audit events found.
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {events.map((evt) => (
                <article key={evt.eventId} className="space-y-2 p-4 text-xs">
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
                  </div>

                  {evt.reason && (
                    <p className="break-words text-[11px] text-slate-300">
                      {evt.reason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-300">
                    <span>
                      {evt.actorType} ·{" "}
                      <span className="font-mono">
                        {evt.actorId ? truncateHash(String(evt.actorId), 10) : "anon"}
                      </span>
                    </span>
                    <span className="break-all font-mono">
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
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-300">
                        {evt.actorType} ·{" "}
                        <span className="font-mono text-[11px] text-slate-200">
                          {evt.actorId ? truncateHash(String(evt.actorId), 10) : "anon"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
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
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-slate-300">
                        {truncateHash(evt.currentHash, 16)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
