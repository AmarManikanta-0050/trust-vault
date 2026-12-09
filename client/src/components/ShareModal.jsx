import { useCallback, useEffect, useState } from "react";
import { Search, Shield, Trash2, UserPlus, X } from "lucide-react";
import { getApiErrorMessage, shareApi, userApi } from "../services/api";

export function ShareModal({ documentItem, onClose, onUpdated }) {
  const [shares, setShares] = useState([]);
  const [loadingShares, setLoadingShares] = useState(true);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permission, setPermission] = useState("view");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadShares = useCallback(async () => {
    if (!documentItem) return;
    setLoadingShares(true);
    setError("");
    try {
      const res = await shareApi.list(documentItem.id);
      setShares(res?.data?.shares || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load shares."));
    } finally {
      setLoadingShares(false);
    }
  }, [documentItem]);

  useEffect(() => {
    loadShares();
  }, [loadShares]);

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
      setNotice(`Granted ${permission} access to ${selectedUser.username}.`);
      setSelectedUser(null);
      setQuery("");
      setSearchResults([]);
      await loadShares();
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create share."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (shareId, nextPermission) => {
    setError("");
    setNotice("");
    try {
      await shareApi.updatePermission(documentItem.id, shareId, nextPermission);
      setNotice(`Updated permission to ${nextPermission}.`);
      await loadShares();
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to update permission."));
    }
  };

  const handleRevoke = async (shareId) => {
    setError("");
    setNotice("");
    try {
      await shareApi.revoke(documentItem.id, shareId);
      setNotice("Access revoked immediately.");
      await loadShares();
      onUpdated?.();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to revoke share."));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0D131F]/95 shadow-2xl shadow-black/70 backdrop-blur-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-white">
              Manage Access: {documentItem.originalName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
              {notice}
            </div>
          )}

          <form
            onSubmit={handleGrantShare}
            className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
          >
            <label className="block text-xs font-semibold text-slate-300">
              Add Recipient
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-500" />
              <input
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
              <p className="text-xs text-slate-400">Searching users…</p>
            )}

            {searchResults.length > 0 && !selectedUser && (
              <ul className="max-h-40 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/10 bg-[#070B12]">
                {searchResults.map((candidate) => (
                  <li key={candidate._id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(candidate);
                        setQuery(`${candidate.fullName} (${candidate.email})`);
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-emerald-400/10"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {candidate.fullName}
                        </p>
                        <p className="text-slate-400">
                          @{candidate.username} · {candidate.email}
                        </p>
                      </div>
                      <span className="font-semibold text-emerald-300">
                        Select
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <select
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
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {submitting ? "Sharing…" : "Grant Access"}
              </button>
            </div>
          </form>

          <div>
            <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              Active Recipients ({shares.length})
            </h4>

            {loadingShares ? (
              <p className="text-xs text-slate-400">Loading active shares…</p>
            ) : shares.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/[0.12] p-4 text-center text-xs text-slate-400">
                This document is private. No active external shares.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-white/[0.02]">
                {shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {share.recipient?.fullName || "Recipient"}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        @{share.recipient?.username || share.recipientId} ·{" "}
                        {share.recipient?.email || ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={share.permission}
                        onChange={(e) =>
                          handleChangePermission(share.id, e.target.value)
                        }
                        className="tv-select py-1.5"
                        aria-label="Change share permission"
                      >
                        <option value="view">View Only</option>
                        <option value="download">Can Download</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRevoke(share.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
