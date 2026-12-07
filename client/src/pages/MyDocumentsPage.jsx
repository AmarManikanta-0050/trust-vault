import { useCallback, useEffect, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  Share2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { PreviewModal } from "../components/PreviewModal";
import { ShareModal } from "../components/ShareModal";
import {
  documentApi,
  getApiErrorMessage,
  parseBlobError,
} from "../services/api";
import {
  ALLOWED_EXTENSIONS,
  formatBytes,
  formatDateTime,
  truncateHash,
  validateClientFile,
} from "../utils/formatters";

export function MyDocumentsPage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewDoc, setPreviewDoc] = useState(null);
  const [shareDoc, setShareDoc] = useState(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await documentApi.listOwned();
      setDocuments(res?.data?.documents || []);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to load your documents."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleFileUpload = async (file) => {
    setError("");
    setNotice("");

    const validationError = validateClientFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploading(true);
    try {
      const res = await documentApi.upload(file);
      const uploaded = res?.data?.document;
      setNotice(`Uploaded "${uploaded?.originalName}" privately to TrustVault.`);
      await loadDocuments();
    } catch (err) {
      setError(getApiErrorMessage(err, "Document upload failed."));
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  };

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
      const msg = await parseBlobError(err, "Failed to download document.");
      setError(msg);
    }
  };

  const handleDelete = async (doc) => {
    if (
      !window.confirm(
        `Soft-delete "${doc.originalName}"? All recipients will lose access immediately.`
      )
    ) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await documentApi.softDelete(doc.id);
      setNotice(`"${doc.originalName}" has been soft-deleted.`);
      await loadDocuments();
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to delete document."));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">My Documents</h1>
        <p className="text-xs text-slate-500">
          Files are private by default and stored in MongoDB GridFS (trustvault_files) with server-generated keys.
        </p>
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

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
          dragActive
            ? "border-sky-500 bg-sky-50"
            : "border-slate-300 bg-white hover:border-slate-400"
        }`}
      >
        <UploadCloud className="mx-auto h-8 w-8 text-sky-600" />
        <p className="mt-2 text-sm font-semibold text-slate-900">
          {uploading
            ? "Validating signature & uploading to private vault…"
            : "Drag and drop a file here, or choose from your computer"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Allowed: {ALLOWED_EXTENSIONS.join(", ").toUpperCase()} · Max size: 10 MB
        </p>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">
          <input
            type="file"
            className="hidden"
            disabled={uploading}
            accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) handleFileUpload(selected);
              e.target.value = "";
            }}
          />
          {uploading ? "Uploading…" : "Select File"}
        </label>
      </div>

      {/* Owned Documents Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Active Owned Documents ({documents.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading documents…</div>
        ) : documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No documents uploaded yet. Upload your first confidential file above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-4 py-3">Type &amp; Size</th>
                  <th className="px-4 py-3">SHA-256</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-sky-600" />
                        <span className="font-semibold text-slate-900">
                          {doc.originalName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium uppercase">
                        {doc.extension}
                      </span>
                      {formatBytes(doc.fileSize)}
                    </td>
                    <td
                      className="px-4 py-3.5 font-mono text-[11px] text-slate-500"
                      title={doc.checksum}
                    >
                      {truncateHash(doc.checksum, 12)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {formatDateTime(doc.uploadedAt)}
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
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-semibold text-sky-700 hover:bg-sky-100"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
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

      {shareDoc && (
        <ShareModal
          documentItem={shareDoc}
          onClose={() => setShareDoc(null)}
          onUpdated={loadDocuments}
        />
      )}
    </div>
  );
}
