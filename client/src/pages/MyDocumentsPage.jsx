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
  getFileAccentClass,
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
        `Soft-delete "${doc.originalName}"? All recipients will lose future access immediately (files already downloaded earlier cannot be erased remotely).`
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
      {error && (
        <div
          role="alert"
          className="break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="break-words rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200"
        >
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
        className={`tv-card border-2 border-dashed p-7 text-center transition ${
          dragActive
            ? "border-emerald-400 bg-emerald-400/10"
            : "border-white/[0.12] hover:border-emerald-400/40"
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 shadow-[0_0_20px_-4px_rgba(52,211,153,0.4)]">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-white">
          {uploading
            ? "Validating signature & uploading to private vault…"
            : "Drag and drop a file here, or choose from your computer"}
        </p>
        <p className="mt-1.5 text-xs text-slate-300">
          Allowed: {ALLOWED_EXTENSIONS.join(", ").toUpperCase()} · Max size: 10 MB
        </p>
        <label
          htmlFor="document-upload-input"
          className="tv-btn-primary mt-5 cursor-pointer py-2 focus-within:ring-2 focus-within:ring-emerald-300 focus-within:ring-offset-2 focus-within:ring-offset-[#05080D]"
        >
          <input
            id="document-upload-input"
            type="file"
            aria-label="Choose a document file to upload"
            className="sr-only"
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

      {/* Owned Documents Container */}
      <div className="tv-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">
            Active Owned Documents ({documents.length})
          </h2>
          <p className="text-[11px] text-slate-300">
            Private by default until shared. Deletion revokes all future access immediately.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-300">Loading documents…</div>
        ) : documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-300">
            No documents uploaded yet. Upload your first confidential file above.
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {documents.map((doc) => (
                <article key={doc.id} className="space-y-3 p-4">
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
                        {doc.extension.toUpperCase()} · {formatBytes(doc.fileSize)} ·{" "}
                        {formatDateTime(doc.uploadedAt)}
                      </p>
                    </div>
                  </div>

                  <p
                    className="break-all rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 font-mono text-[11px] text-slate-300"
                    title={doc.checksum}
                  >
                    SHA-256: {truncateHash(doc.checksum, 18)}
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      aria-label={`Preview ${doc.originalName}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/[0.09] hover:text-white"
                    >
                      <Eye className="h-4 w-4" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      aria-label={`Download ${doc.originalName}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/[0.09] hover:text-white"
                    >
                      <Download className="h-4 w-4" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareDoc(doc)}
                      aria-label={`Share ${doc.originalName}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
                    >
                      <Share2 className="h-4 w-4" />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      aria-label={`Delete ${doc.originalName}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-white/[0.06] text-left text-xs">
                <thead className="bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <tr>
                    <th className="px-5 py-3.5">Document</th>
                    <th className="px-4 py-3.5">Type &amp; Size</th>
                    <th className="px-4 py-3.5">SHA-256</th>
                    <th className="px-4 py-3.5">Uploaded</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {documents.map((doc) => (
                    <tr
                      key={doc.id}
                      className="transition hover:bg-white/[0.03]"
                    >
                      <td className="max-w-[260px] px-5 py-3.5 lg:max-w-[340px]">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getFileAccentClass(
                              doc.extension
                            )}`}
                          >
                            <FileText className="h-4 w-4" />
                          </div>
                          <span
                            title={doc.originalName}
                            className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] font-semibold text-slate-100"
                          >
                            {doc.originalName}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-300">
                        <span className="mr-2 rounded-md border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-medium uppercase text-slate-200">
                          {doc.extension}
                        </span>
                        {formatBytes(doc.fileSize)}
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-slate-300"
                        title={doc.checksum}
                      >
                        {truncateHash(doc.checksum, 12)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-300">
                        {formatDateTime(doc.uploadedAt)}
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
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            aria-label={`Download ${doc.originalName}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-medium text-slate-100 transition hover:bg-white/[0.08] hover:text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareDoc(doc)}
                            aria-label={`Share ${doc.originalName}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 font-semibold text-sky-200 transition hover:bg-sky-500/20"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Share
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            aria-label={`Delete ${doc.originalName}`}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-200 transition hover:bg-rose-500/20"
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
          </>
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
