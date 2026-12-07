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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Eye className="h-4 w-4 shrink-0 text-sky-600" />
            <h3 className="truncate text-sm font-semibold text-slate-900">
              {documentItem.originalName}
            </h3>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
              {documentItem.extension}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-4">
          {loading && (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              Streaming private preview from TrustVault…
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center justify-center rounded-lg border border-red-200 bg-red-50 p-8 text-center">
              <AlertTriangle className="h-8 w-8 text-red-600" />
              <p className="mt-3 text-sm font-semibold text-red-900">
                Preview Unavailable
              </p>
              <p className="mt-1 text-xs text-red-700">{error}</p>
            </div>
          )}

          {!loading && restrictedInfo && (
            <div className="flex flex-col items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-8 text-center">
              <Lock className="h-8 w-8 text-amber-600" />
              <p className="mt-3 text-sm font-semibold text-amber-950">
                Restricted Office Document Preview (.{restrictedInfo.extension})
              </p>
              <p className="mt-1.5 max-w-md text-xs text-amber-800">
                {restrictedInfo.message}
              </p>
            </div>
          )}

          {!loading && !error && !restrictedInfo && textContent !== "" && (
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed text-slate-800">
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
                className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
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
                  className="max-h-[68vh] rounded-lg border border-slate-200 bg-white object-contain"
                />
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
