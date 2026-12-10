import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Lock } from "lucide-react";
import { PreviewModal } from "../components/PreviewModal";
import {
  documentApi,
  getApiErrorMessage,
  parseBlobError,
} from "../services/api";
import {
  formatBytes,
  formatDateTime,
  getFileAccentClass,
} from "../utils/formatters";

const REVOKED_MESSAGE = "Access to this document was revoked by the owner.";
const POLL_INTERVAL_MS = 5000;

export function SharedWithMePage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewDoc, setPreviewDoc] = useState(null);
  const [downloadingId, setDownloadingId] = useState("");
  const previewDocRef = useRef(null);
  previewDocRef.current = previewDoc;

  const handleRevokedDocument = useCallback((docId, { closePreview = false } = {}) => {
    setError(REVOKED_MESSAGE);
    setDocuments((prev) => prev.filter((item) => item.id !== docId));
    if (closePreview) {
      setPreviewDoc((current) =>
        current && current.id === docId ? null : current
      );
    }
  }, []);

  const loadSharedDocuments = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const res = await documentApi.listShared();
      const nextDocs = res?.data?.documents || [];
      setDocuments(nextDocs);

      const activePreview = previewDocRef.current;
      if (activePreview && !nextDocs.some((item) => item.id === activePreview.id)) {
        handleRevokedDocument(activePreview.id, { closePreview: true });
      }
    } catch (err) {
      if (!silent) {
        setError(getApiErrorMessage(err, "Failed to load shared documents."));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [handleRevokedDocument]);

  useEffect(() => {
    loadSharedDocuments();
  }, [loadSharedDocuments]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        loadSharedDocuments({ silent: true });
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, POLL_INTERVAL_MS);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [loadSharedDocuments]);

  const handleDownload = async (doc) => {
    setError("");
    setDownloadingId(doc.id);
    try {
      const response = await documentApi.downloadBlob(doc.id);
      const blobUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = doc.originalName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403 || status === 404) {
        handleRevokedDocument(doc.id, { closePreview: true });
        return;
      }
      const msg = await parseBlobError(
        err,
        "Download was denied by the server."
      );
      setError(msg);
      await loadSharedDocuments({ silent: true });
    } finally {
      setDownloadingId((current) => (current === doc.id ? "" : current));
    }
  };

  const handlePreviewAccessDenied = useCallback(
    (_status, revokedDoc) => {
      if (revokedDoc?.id) {
        handleRevokedDocument(revokedDoc.id, { closePreview: true });
      }
    },
    [handleRevokedDocument]
  );

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="tv-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">
            Active Shared Documents ({documents.length})
          </h2>
          <p className="text-[11px] text-slate-300">
            View-only access blocks downloads on the server; it cannot stop screenshots or copying.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-300">
            Loading shared documents…
          </div>
        ) : documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-300">
            No documents are currently shared with your account.
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {documents.map((doc) => {
                const canDownload = doc.permission === "download";
                return (
                  <article key={doc.shareId || doc.id} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${getFileAccentClass(
                          doc.extension
                        )}`}
                      >
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="break-words [overflow-wrap:anywhere] text-sm font-semibold text-white">
                          {doc.originalName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-300">
                          {doc.extension.toUpperCase()} ·{" "}
                          {formatBytes(doc.fileSize)} · Shared{" "}
                          {formatDateTime(doc.sharedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-100">
                          Owner: {doc.owner?.fullName || "Document Owner"}
                        </p>
                        <p className="break-all text-[11px] text-slate-300">
                          {doc.owner?.email ||
                            (doc.owner?.username
                              ? `@${doc.owner.username}`
                              : doc.ownerId)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                          canDownload
                            ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                            : "bg-sky-500/10 text-sky-300 ring-sky-500/25"
                        }`}
                      >
                        {canDownload ? "Can Download" : "View Only"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        aria-label={`Preview ${doc.originalName}`}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/[0.1]"
                      >
                        <Eye className="h-4 w-4" />
                        Preview
                      </button>

                      {canDownload ? (
                        <button
                          type="button"
                          disabled={downloadingId === doc.id}
                          onClick={() => handleDownload(doc)}
                          aria-label={`Download ${doc.originalName}`}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Download className="h-4 w-4" />
                          {downloadingId === doc.id ? "Downloading…" : "Download"}
                        </button>
                      ) : (
                        <span
                          title="Download disabled for View Only permission"
                          className="inline-flex min-h-[44px] flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.02] px-3 py-2 text-xs font-medium text-slate-400"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          View Only
                        </span>
                      )}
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
                    <th className="px-5 py-3.5">Document</th>
                    <th className="px-4 py-3.5">Owner</th>
                    <th className="px-4 py-3.5">Permission</th>
                    <th className="px-4 py-3.5">Shared</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {documents.map((doc) => {
                    const canDownload = doc.permission === "download";
                    return (
                      <tr
                        key={doc.shareId || doc.id}
                        className="transition hover:bg-white/[0.03]"
                      >
                        <td className="max-w-[260px] px-5 py-3.5 lg:max-w-[320px]">
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getFileAccentClass(
                                doc.extension
                              )}`}
                            >
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                title={doc.originalName}
                                className="break-words [overflow-wrap:anywhere] font-semibold text-slate-100"
                              >
                                {doc.originalName}
                              </p>
                              <p className="text-[11px] text-slate-300">
                                {doc.extension.toUpperCase()} ·{" "}
                                {formatBytes(doc.fileSize)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5">
                          <p className="truncate font-medium text-slate-100">
                            {doc.owner?.fullName || "Document Owner"}
                          </p>
                          <p className="break-all text-[11px] text-slate-300">
                            {doc.owner?.email ||
                              (doc.owner?.username
                                ? `@${doc.owner.username}`
                                : doc.ownerId)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                              canDownload
                                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                                : "bg-sky-500/10 text-sky-300 ring-sky-500/25"
                            }`}
                          >
                            {canDownload ? "Can Download" : "View Only"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-slate-300">
                          {formatDateTime(doc.sharedAt)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              aria-label={`Preview ${doc.originalName}`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-medium text-slate-100 transition hover:bg-white/[0.08] hover:text-white"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>

                            {canDownload ? (
                              <button
                                type="button"
                                disabled={downloadingId === doc.id}
                                onClick={() => handleDownload(doc)}
                                aria-label={`Download ${doc.originalName}`}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {downloadingId === doc.id ? "Downloading…" : "Download"}
                              </button>
                            ) : (
                              <span
                                title="Download disabled for View Only permission"
                                className="inline-flex min-h-[38px] cursor-not-allowed items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5 font-medium text-slate-400"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                View Only
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {previewDoc && (
        <PreviewModal
          documentItem={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onAccessDenied={handlePreviewAccessDenied}
        />
      )}
    </div>
  );
}
