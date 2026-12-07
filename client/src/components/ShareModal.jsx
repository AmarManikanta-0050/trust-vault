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
      setError("Select a verified recipient from the search results.");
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">
              Manage Access: {documentItem.originalName}
            </h3>
            <p className="text-xs text-slate-500">
              Share with verified users or revoke permissions immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800">
              {notice}
            </div>
          )}

          <form onSubmit={handleGrantShare} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <label className="block text-xs font-semibold text-slate-700">
              Add Verified Recipient
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedUser(null);
                }}
                placeholder="Search by email or username…"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
              />
            </div>

            {searching && (
              <p className="text-xs text-slate-500">Searching verified users…</p>
            )}

            {searchResults.length > 0 && !selectedUser && (
              <ul className="max-h-40 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                {searchResults.map((candidate) => (
                  <li key={candidate._id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(candidate);
                        setQuery(`${candidate.fullName} (${candidate.email})`);
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-sky-50"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {candidate.fullName}
                        </p>
                        <p className="text-slate-500">
                          @{candidate.username} · {candidate.email}
                        </p>
                      </div>
                      <span className="font-medium text-sky-600">Select</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                <option value="view">View Only (Preview allowed)</option>
                <option value="download">Can Download (Preview + Original)</option>
              </select>

              <button
                type="submit"
                disabled={submitting || !selectedUser}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {submitting ? "Sharing…" : "Grant Access"}
              </button>
            </div>
          </form>

          <div>
            <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Shield className="h-3.5 w-3.5" />
              Active Recipients ({shares.length})
            </h4>

            {loadingShares ? (
              <p className="text-xs text-slate-500">Loading active shares…</p>
            ) : shares.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                This document is private. No active external shares.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {share.recipient?.fullName || "Recipient"}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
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
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-600 focus:outline-none"
                        aria-label="Change share permission"
                      >
                        <option value="view">View Only</option>
                        <option value="download">Can Download</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRevoke(share.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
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
