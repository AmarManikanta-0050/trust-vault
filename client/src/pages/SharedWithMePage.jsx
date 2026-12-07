import { useCallback, useEffect, useState } from "react";
import { Download, Eye, FileText, Lock } from "lucide-react";
import { PreviewModal } from "../components/PreviewModal";
import {
  documentApi,
  getApiErrorMessage,
  parseBlobError,
} from "../services/api";
import { formatBytes, formatDateTime } from "../utils/formatters";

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
      <div>
        <h1 className="text-xl font-bold text-slate-900">Shared With Me</h1>
        <p className="text-xs text-slate-500">
          Permissions are re-checked on the backend for every preview and download.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Shared Documents ({documents.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">
            Loading shared documents…
          </div>
        ) : documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No documents are currently shared with your account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Permission</th>
                  <th className="px-4 py-3">Shared</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {documents.map((doc) => {
                  const canDownload = doc.permission === "download";
                  return (
                    <tr key={doc.shareId || doc.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-sky-600" />
                          <div>
                            <p className="font-semibold text-slate-900">
                              {doc.originalName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {doc.extension.toUpperCase()} ·{" "}
                              {formatBytes(doc.fileSize)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">
                          {doc.owner?.fullName || "Document Owner"}
                        </p>
                        <p className="text-[11px] text-slate-500">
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
                              ? "bg-teal-50 text-teal-700 ring-teal-200"
                              : "bg-sky-50 text-sky-700 ring-sky-200"
                          }`}
                        >
                          {canDownload ? "Can Download" : "View Only"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {formatDateTime(doc.sharedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Preview
                          </button>

                          {canDownload ? (
                            <button
                              type="button"
                              onClick={() => handleDownload(doc)}
                              className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 font-semibold text-teal-800 hover:bg-teal-100"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </button>
                          ) : (
                            <span
                              title="Download disabled for View Only permission"
                              className="inline-flex cursor-not-allowed items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1.5 font-medium text-slate-400"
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
