import { useEffect, useState } from "react";
import { AlertTriangle, Eye, Lock, X } from "lucide-react";
import { documentApi, parseBlobError } from "../services/api";

export function PreviewModal({ documentItem, onClose }) {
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
  }, [documentItem]);

  if (!documentItem) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0D131F]/95 shadow-2xl shadow-black/70 backdrop-blur-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Eye className="h-4 w-4 shrink-0 text-emerald-400" />
            <h3 className="truncate text-sm font-semibold text-white">
              {documentItem.originalName}
            </h3>
            <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium uppercase text-slate-300">
              {documentItem.extension}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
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
