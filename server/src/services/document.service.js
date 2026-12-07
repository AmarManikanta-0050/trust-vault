import crypto from "node:crypto";
import { Document } from "../models/Document.js";
import { Share } from "../models/Share.js";
import { NotFoundError, UnauthorizedError } from "../utils/errors.js";
import { validateUploadedFile } from "../utils/fileValidation.js";
import { createStorageService } from "./storage.service.js";

export const PREVIEWABLE_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "txt",
]);

export function sanitizeDocument(doc) {
  return {
    id: doc._id.toString(),
    ownerId: doc.ownerId.toString(),
    originalName: doc.originalName,
    extension: doc.extension,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    checksum: doc.checksum,
    status: doc.status,
    uploadedAt: doc.uploadedAt,
    deletedAt: doc.deletedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function createDocumentService(options = {}) {
  const storageService =
    options.storageService || createStorageService({ s3Client: options.s3Client });

  return {
    async uploadDocument({ user, file }) {
      if (!user?._id) {
        throw new UnauthorizedError("Authentication required");
      }

      const validated = await validateUploadedFile(file);
      const ownerId = user._id.toString();
      const storageKey = `docs/${ownerId}/${crypto.randomUUID()}.${validated.extension}`;
      const checksum = crypto
        .createHash("sha256")
        .update(validated.buffer)
        .digest("hex");

      await storageService.uploadPrivateObject({
        key: storageKey,
        body: validated.buffer,
        contentType: validated.mimeType,
      });

      try {
        const doc = await Document.create({
          ownerId: user._id,
          originalName: validated.originalName,
          storageKey,
          extension: validated.extension,
          mimeType: validated.mimeType,
          fileSize: validated.fileSize,
          checksum,
          status: "active",
          uploadedAt: new Date(),
        });

        return sanitizeDocument(doc);
      } catch (dbErr) {
        try {
          await storageService.deleteObject({ key: storageKey });
        } catch (cleanupErr) {
          if (process.env.NODE_ENV !== "test") {
            console.error("Compensating R2 object cleanup failed", {
              code: cleanupErr?.code || "R2_CLEANUP_FAILED",
            });
          }
        }
        throw dbErr;
      }
    },

    async listOwnedDocuments({ user }) {
      if (!user?._id) {
        throw new UnauthorizedError("Authentication required");
      }

      const docs = await Document.find({
        ownerId: user._id,
        status: "active",
      })
        .select("-storageKey")
        .sort({ uploadedAt: -1 });

      return docs.map(sanitizeDocument);
    },

    async listSharedDocuments({ user }) {
      if (!user?._id) {
        throw new UnauthorizedError("Authentication required");
      }

      const shares = await Share.find({
        recipientId: user._id,
        status: "active",
      })
        .populate({
          path: "documentId",
          match: { status: "active" },
          select: "-storageKey",
        })
        .sort({ updatedAt: -1 });

      return shares
        .filter((share) => share.documentId && share.documentId.status === "active")
        .map((share) => ({
          ...sanitizeDocument(share.documentId),
          shareId: share._id.toString(),
          permission: share.permission,
          sharedAt: share.createdAt,
        }));
    },

    async getPreviewStream({ document }) {
      if (!document || document.status !== "active") {
        throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
      }

      if (!PREVIEWABLE_EXTENSIONS.has(document.extension)) {
        return {
          supported: false,
          document: sanitizeDocument(document),
        };
      }

      const object = await storageService.getObjectStream({
        key: document.storageKey,
      });

      return {
        supported: true,
        stream: object.stream,
        contentLength: object.contentLength ?? document.fileSize,
        contentType:
          document.extension === "txt"
            ? "text/plain; charset=utf-8"
            : document.mimeType,
      };
    },

    async getDownloadStream({ document }) {
      if (!document || document.status !== "active") {
        throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
      }

      const object = await storageService.getObjectStream({
        key: document.storageKey,
      });

      return {
        stream: object.stream,
        contentLength: object.contentLength ?? document.fileSize,
        contentType: document.mimeType,
      };
    },

    async softDeleteDocument({ document }) {
      if (!document || document.status !== "active") {
        throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
      }

      document.status = "deleted";
      document.deletedAt = new Date();
      await document.save();

      return sanitizeDocument(document);
    },
  };
}
