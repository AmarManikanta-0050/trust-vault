import { useEffect, useState } from "react";
import { AlertTriangle, Eye, Lock, X } from "lucide-react";
import { documentApi, parseBlobError } from "../services/api";

export function PreviewModal({ documentItem, onClose, onAccessDenied }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [restrictedInfo, setRestrictedInfo] = useState(null);
  const [blobUrl, setBlobUrl] = useState("");
  const [textContent, setTextContent] = useState("");
  const [mimeType, setMimeType] = useState("");

  useEffect(() => {
    if (!documentItem) return;

    let active = true;
    let createdUrl = "";

    const loadPreview = async () => {
      setLoading(true);
      setError("");
      setRestrictedInfo(null);
      setBlobUrl("");
      setTextContent("");

      try {
        const response = await documentApi.previewBlob(documentItem.id);
        const contentType = String(
          response.headers["content-type"] || ""
        ).toLowerCase();

        if (contentType.includes("application/json")) {
          const text = await response.data.text();
          const parsed = JSON.parse(text);
          if (!active) return;
          setRestrictedInfo({
            message:
              parsed?.message ||
              "Preview is restricted for this Office document format.",
            extension: parsed?.data?.extension || documentItem.extension,
          });
          return;
        }

        if (contentType.startsWith("text/")) {
          const text = await response.data.text();
          if (!active) return;
          setMimeType("text/plain");
          setTextContent(text);
          return;
        }

        createdUrl = URL.createObjectURL(response.data);
        if (!active) {
          URL.revokeObjectURL(createdUrl);
          return;
        }
        setMimeType(contentType || documentItem.mimeType);
        setBlobUrl(createdUrl);
      } catch (err) {
        if (!active) return;
        const status = err?.response?.status;
        if ((status === 403 || status === 404) && onAccessDenied) {
          onAccessDenied(status, documentItem);
          return;
        }
        const msg = await parseBlobError(err, "Unable to preview document.");
        setError(msg);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadPreview();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [documentItem, onAccessDenied]);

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

  if (!documentItem) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="tv-card flex max-h-[90vh] w-full max-w-4xl flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Eye className="h-4 w-4 shrink-0 text-emerald-400" />
            <h3
              id="preview-modal-title"
              title={documentItem.originalName}
              className="truncate text-sm font-semibold text-white"
            >
              {documentItem.originalName}
            </h3>
            <span className="shrink-0 rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium uppercase text-slate-200">
              {documentItem.extension}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/[0.06] bg-white/[0.02] px-5 py-2 text-[11px] text-slate-300">
          Server-enforced preview stream with no public URLs. Viewing a file on screen does not prevent screenshots or local copying.
        </div>

        <div className="flex-1 overflow-auto bg-[#070B12] p-4 sm:p-5">
          {loading && (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Loading document preview…
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
              <AlertTriangle className="h-8 w-8 text-rose-400" />
              <p className="mt-3 text-sm font-semibold text-rose-100">
                Preview Unavailable
              </p>
              <p className="mt-1 text-xs text-rose-200">{error}</p>
            </div>
          )}

          {!loading && restrictedInfo && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 p-8 text-center">
              <Lock className="h-8 w-8 text-amber-400" />
              <p className="mt-3 text-sm font-semibold text-amber-100">
                Restricted Office Document Preview (.{restrictedInfo.extension})
              </p>
              <p className="mt-1.5 max-w-md text-xs text-amber-200/90">
                {restrictedInfo.message}
              </p>
            </div>
          )}

          {!loading && !error && !restrictedInfo && textContent !== "" && (
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-white/[0.08] bg-[#0B101B] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {textContent}
            </pre>
          )}

          {!loading &&
            !error &&
            !restrictedInfo &&
            blobUrl &&
            mimeType.includes("pdf") && (
              <iframe
                title={`Preview ${documentItem.originalName}`}
                src={blobUrl}
                className="h-[68vh] w-full rounded-xl border border-white/10 bg-white"
              />
            )}

          {!loading &&
            !error &&
            !restrictedInfo &&
            blobUrl &&
            mimeType.startsWith("image/") && (
              <div className="flex justify-center">
                <img
                  src={blobUrl}
                  alt={documentItem.originalName}
                  className="max-h-[68vh] rounded-xl border border-white/10 bg-white object-contain"
                />
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
