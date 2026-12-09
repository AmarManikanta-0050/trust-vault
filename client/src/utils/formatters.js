export const ALLOWED_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "txt",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "png",
  "jpg",
  "jpeg",
  "webp",
];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function validateClientFile(file) {
  if (!file) {
    return "Please choose a file to upload.";
  }

  if (file.size === 0) {
    return "Empty files cannot be uploaded.";
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return "Maximum upload size is 10 MB.";
  }

  const parts = String(file.name || "").split(".");
  const ext = parts.length > 1 ? parts.pop().toLowerCase() : "";
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `Unsupported file type (.${ext || "unknown"}). Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`;
  }

  return null;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function truncateHash(hash, length = 14) {
  if (!hash || typeof hash !== "string") return "—";
  if (hash.length <= length) return hash;
  return `${hash.slice(0, length)}…`;
}

export function getFileAccentClass(extension) {
  const ext = String(extension || "").toLowerCase();
  if (ext === "pdf") {
    return "border-rose-500/30 bg-rose-500/15 text-rose-400";
  }
  if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return "border-sky-500/30 bg-sky-500/15 text-sky-400";
  }
  if (["xls", "xlsx"].includes(ext)) {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-400";
  }
  return "border-indigo-500/30 bg-indigo-500/15 text-indigo-300";
}
