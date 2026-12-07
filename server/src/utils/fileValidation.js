import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import multer from "multer";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "./errors.js";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_FILE_TYPES = Object.freeze({
  pdf: {
    allowedMimes: ["application/pdf"],
    expectedDetectedExts: ["pdf"],
    canonicalMime: "application/pdf",
  },
  doc: {
    allowedMimes: ["application/msword"],
    expectedDetectedExts: ["cfb", "doc"],
    canonicalMime: "application/msword",
  },
  docx: {
    allowedMimes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    expectedDetectedExts: ["docx"],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  txt: {
    allowedMimes: ["text/plain"],
    expectedDetectedExts: [],
    canonicalMime: "text/plain",
    isText: true,
  },
  xls: {
    allowedMimes: ["application/vnd.ms-excel"],
    expectedDetectedExts: ["cfb", "xls"],
    canonicalMime: "application/vnd.ms-excel",
  },
  xlsx: {
    allowedMimes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    expectedDetectedExts: ["xlsx"],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  ppt: {
    allowedMimes: ["application/vnd.ms-powerpoint"],
    expectedDetectedExts: ["cfb", "ppt"],
    canonicalMime: "application/vnd.ms-powerpoint",
  },
  pptx: {
    allowedMimes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    expectedDetectedExts: ["pptx"],
    canonicalMime:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  png: {
    allowedMimes: ["image/png"],
    expectedDetectedExts: ["png"],
    canonicalMime: "image/png",
  },
  jpg: {
    allowedMimes: ["image/jpeg", "image/jpg"],
    expectedDetectedExts: ["jpg"],
    canonicalMime: "image/jpeg",
  },
  jpeg: {
    allowedMimes: ["image/jpeg", "image/jpg"],
    expectedDetectedExts: ["jpg"],
    canonicalMime: "image/jpeg",
  },
  webp: {
    allowedMimes: ["image/webp"],
    expectedDetectedExts: ["webp"],
    canonicalMime: "image/webp",
  },
});

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
}).fields([
  { name: "file", maxCount: 1 },
  { name: "document", maxCount: 1 },
]);

export function uploadDocumentMiddleware(req, res, next) {
  multerUpload(req, res, (err) => {
    if (err) {
      return next(err);
    }

    const fileEntries = req.files?.file || [];
    const docEntries = req.files?.document || [];
    const totalFiles = fileEntries.length + docEntries.length;

    if (totalFiles > 1) {
      return next(new BadRequestError("Only one file may be uploaded per request"));
    }

    req.file = fileEntries[0] || docEntries[0] || undefined;
    return next();
  });
}

export function normalizeSafeFilename(rawName) {
  if (typeof rawName !== "string") {
    throw new BadRequestError("Filename is required");
  }

  if (
    rawName.includes("\0") ||
    rawName.includes("/") ||
    rawName.includes("\\") ||
    rawName.includes("..")
  ) {
    throw new BadRequestError("Invalid filename");
  }

  // Strip ASCII control characters and collapse whitespace for safe metadata storage.
  const cleaned = rawName
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length > 255) {
    throw new BadRequestError("Invalid filename");
  }

  const extWithDot = path.extname(cleaned);
  const stem = cleaned.slice(0, cleaned.length - extWithDot.length).trim();
  const extension = extWithDot.slice(1).toLowerCase();

  if (!stem || !extension || stem.startsWith(".")) {
    throw new BadRequestError("Filename must include a valid name and extension");
  }

  if (!Object.hasOwn(ALLOWED_FILE_TYPES, extension)) {
    throw new UnsupportedMediaTypeError("This file type is not supported");
  }

  return {
    originalName: `${stem}.${extension}`,
    extension,
  };
}

export function isSafeUtf8Text(buffer) {
  let decoded;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return false;
  }

  for (let i = 0; i < decoded.length; i += 1) {
    const code = decoded.charCodeAt(i);
    if (
      code === 0x00 ||
      (code >= 0x01 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f
    ) {
      return false;
    }
  }

  return true;
}

export async function validateUploadedFile(file) {
  if (!file) {
    throw new BadRequestError("No file provided");
  }

  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0 || file.size === 0) {
    throw new BadRequestError("Empty files are not allowed");
  }

  if (file.buffer.length > MAX_FILE_SIZE_BYTES || file.size > MAX_FILE_SIZE_BYTES) {
    throw new PayloadTooLargeError("Maximum upload size is 10 MB");
  }

  const { originalName, extension } = normalizeSafeFilename(file.originalname);
  const rule = ALLOWED_FILE_TYPES[extension];

  const declaredMime =
    typeof file.mimetype === "string"
      ? file.mimetype.split(";")[0].trim().toLowerCase()
      : "";

  if (!rule.allowedMimes.includes(declaredMime)) {
    throw new UnsupportedMediaTypeError("This file type is not supported");
  }

  const detected = await fileTypeFromBuffer(file.buffer);

  if (rule.isText) {
    if (detected || !isSafeUtf8Text(file.buffer)) {
      throw new UnsupportedMediaTypeError("This file type is not supported");
    }
  } else {
    if (!detected || !rule.expectedDetectedExts.includes(detected.ext)) {
      throw new UnsupportedMediaTypeError("This file type is not supported");
    }
  }

  return {
    originalName,
    extension,
    mimeType: rule.canonicalMime,
    fileSize: file.buffer.length,
    buffer: file.buffer,
  };
}
