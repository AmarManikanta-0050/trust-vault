import { useCallback, useEffect, useState } from "react";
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

export function SharedWithMePage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewDoc, setPreviewDoc] = useState(null);

  const loadShared = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await documentApi.listShared();
      setDocuments(res?.data?.documents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load shared documents."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShared();
  }, [loadShared]);

  const handleDownload = async (doc) => {
    setError("");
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
      const msg = await parseBlobError(
        err,
        "Download was denied by the server."
      );
      setError(msg);
      await loadShared();
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-white">
        Shared With Me
      </h1>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      <div className="tv-card overflow-hidden">
        <div className="border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">
            Active Shared Documents ({documents.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-400">
            Loading shared documents…
          </div>
        ) : documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No documents are currently shared with your account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
              <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getFileAccentClass(
                              doc.extension
                            )}`}
                          >
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-100">
                              {doc.originalName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {doc.extension.toUpperCase()} ·{" "}
                              {formatBytes(doc.fileSize)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-100">
                          {doc.owner?.fullName || "Document Owner"}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {doc.owner?.email ||
                            (doc.owner?.username
                              ? `@${doc.owner.username}`
                              : doc.ownerId)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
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
                      <td className="px-4 py-3.5 text-slate-400">
                        {formatDateTime(doc.sharedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-medium text-slate-200 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>

                          {canDownload ? (
                            <button
                              type="button"
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </button>
                          ) : (
                            <span
                              title="Download disabled for View Only permission"
                              className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 font-medium text-slate-500"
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
        )}
      </div>

      {previewDoc && (
        <PreviewModal
          documentItem={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
