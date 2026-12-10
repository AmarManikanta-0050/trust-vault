import { useCallback, useEffect, useState } from "react";
import { Search, Shield, Trash2, UserPlus, X } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { getApiErrorMessage, shareApi, userApi } from "../services/api";

function formatPermissionLabel(value) {
  return value === "download" ? "Can Download" : "View Only";
}

export function ShareModal({ documentItem, onClose, onUpdated }) {
  const { showToast } = useToast();
  const [shares, setShares] = useState([]);
  const [loadingShares, setLoadingShares] = useState(true);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permission, setPermission] = useState("view");
  const [submitting, setSubmitting] = useState(false);
  const [pendingShares, setPendingShares] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const setShareBusy = (shareId, action) => {
    setPendingShares((prev) => {
      if (action) {
        return { ...prev, [shareId]: action };
      }
      const next = { ...prev };
      delete next[shareId];
      return next;
    });
  };

  const loadShares = useCallback(
    async ({ silent = false } = {}) => {
      if (!documentItem) return;
      if (!silent) {
        setLoadingShares(true);
      }
      setError("");
      try {
        const res = await shareApi.list(documentItem.id);
        setShares(res?.data?.shares || []);
      } catch (err) {
        setError(getApiErrorMessage(err, "Failed to load shares."));
      } finally {
        if (!silent) {
          setLoadingShares(false);
        }
      }
    },
    [documentItem]
  );

  useEffect(() => {
    loadShares();
  }, [loadShares]);

  useEffect(() => {
    if (!documentItem) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [documentItem, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await userApi.search(trimmed);
        if (!cancelled) {
          setSearchResults(res?.data?.users || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, "Unable to search users."));
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  if (!documentItem) return null;

  const handleGrantShare = async (e) => {
    e.preventDefault();
    if (!selectedUser) {
      setError("Select a recipient from the search results.");
      return;
    }

    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      await shareApi.create(documentItem.id, {
        recipientId: selectedUser._id,
        permission,
      });
      const permLabel = formatPermissionLabel(permission);
      const msg = `Granted ${permLabel} access to ${selectedUser.username}.`;
      setNotice(msg);
      showToast({ message: msg, variant: "emerald" });
      setSelectedUser(null);
      setQuery("");
      setSearchResults([]);
      await loadShares({ silent: true });
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create share."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (shareId, nextPermission) => {
    setShareBusy(shareId, "permission");
    setError("");
    setNotice("");
    try {
      await shareApi.updatePermission(documentItem.id, shareId, nextPermission);
      const permLabel = formatPermissionLabel(nextPermission);
      const msg = `Updated permission to ${permLabel}.`;
      setNotice(msg);
      showToast({ message: msg, variant: "emerald" });
      await loadShares({ silent: true });
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to update permission."));
    } finally {
      setShareBusy(shareId, null);
    }
  };

  const handleRevoke = async (shareId) => {
    setShareBusy(shareId, "revoke");
    setError("");
    setNotice("");
    try {
      await shareApi.revoke(documentItem.id, shareId);
      const msg = "Access revoked immediately.";
      setNotice(msg);
      showToast({ message: msg, variant: "rose" });
      await loadShares({ silent: true });
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to revoke share."));
    } finally {
      setShareBusy(shareId, null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="tv-card flex max-h-[90vh] w-full max-w-xl flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h3
              id="share-modal-title"
              title={`Manage Access: ${documentItem.originalName}`}
              className="truncate text-sm font-semibold text-white"
            >
              Manage Access: {documentItem.originalName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200"
            >
              {notice}
            </div>
          )}

          <form
            onSubmit={handleGrantShare}
            className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
          >
            <label
              htmlFor="share-recipient-search"
              className="block text-xs font-semibold text-slate-200"
            >
              Add Recipient
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400"
              />
              <input
                id="share-recipient-search"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedUser(null);
                }}
                placeholder="Search by email or username…"
                className="tv-input py-2 pl-10 pr-3 text-sm"
              />
            </div>

            {searching && (
              <p className="text-xs text-slate-300">Searching users…</p>
            )}

            {searchResults.length > 0 && !selectedUser && (
              <ul className="max-h-44 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/15 bg-[#070B12]">
                {searchResults.map((candidate) => (
                  <li key={candidate._id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(candidate);
                        setQuery(`${candidate.fullName} (${candidate.email})`);
                        setSearchResults([]);
                      }}
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition hover:bg-emerald-400/10"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-white">
                          {candidate.fullName}
                        </p>
                        <p className="break-all text-slate-300">
                          @{candidate.username} · {candidate.email}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-emerald-300">
                        Select
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <select
                id="share-permission-select"
                aria-label="Permission level for recipient"
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
                className="tv-select flex-1"
              >
                <option value="view">View Only (Preview allowed)</option>
                <option value="download">Can Download (Preview + Original)</option>
              </select>

              <button
                type="submit"
                disabled={submitting || !selectedUser}
                className="tv-btn-primary py-2"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {submitting ? "Sharing…" : "Grant Access"}
              </button>
            </div>

            <p className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-slate-300">
              <strong className="text-amber-200">Honest scope:</strong> View Only blocks raw downloads on the server, but cannot stop screenshots or copying visible preview content. Revoking access cuts off future requests immediately, but cannot delete files a recipient already downloaded.
            </p>
          </form>

          <div>
            <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              Active Recipients ({shares.length})
            </h4>

            {loadingShares ? (
              <p className="text-xs text-slate-300">Loading active shares…</p>
            ) : shares.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.15] p-4 text-center text-xs text-slate-300">
                This document is private. No active external shares.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-white/[0.02]">
                {shares.map((share) => {
                  const busyAction = pendingShares[share.id];
                  return (
                    <div
                      key={share.id}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {share.recipient?.fullName || "Recipient"}
                        </p>
                        <p className="break-all text-[11px] text-slate-300">
                          @{share.recipient?.username || share.recipientId} ·{" "}
                          {share.recipient?.email || ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          disabled={Boolean(busyAction)}
                          value={share.permission}
                          onChange={(e) =>
                            handleChangePermission(share.id, e.target.value)
                          }
                          className="tv-select min-h-[40px] py-1.5 disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={`Change permission for ${share.recipient?.email || "recipient"}`}
                        >
                          <option value="view">View Only</option>
                          <option value="download">Can Download</option>
                        </select>

                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          onClick={() => handleRevoke(share.id)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {busyAction === "revoke" ? "Revoking…" : "Revoke"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
