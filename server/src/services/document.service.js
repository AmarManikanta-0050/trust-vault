import crypto from "node:crypto";
import { Document } from "../models/Document.js";
import { Share } from "../models/Share.js";
import { User } from "../models/User.js";
import { NotFoundError, UnauthorizedError } from "../utils/errors.js";
import { validateUploadedFile } from "../utils/fileValidation.js";
import { recordAuditEvent, runWithAuditTransaction } from "./audit.service.js";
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
    options.storageService ||
    createStorageService({ gridFsBucket: options.gridFsBucket });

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
        const doc = await runWithAuditTransaction(async (session) => {
          const docPayload = {
            ownerId: user._id,
            originalName: validated.originalName,
            storageKey,
            extension: validated.extension,
            mimeType: validated.mimeType,
            fileSize: validated.fileSize,
            checksum,
            status: "active",
            uploadedAt: new Date(),
          };
          const created = session
            ? await Document.create([docPayload], { session })
            : await Document.create(docPayload);
          const createdDoc = Array.isArray(created) ? created[0] : created;

          await recordAuditEvent(
            {
              actorId: user._id,
              actorType: user.accountRole || "user",
              action: "DOCUMENT_UPLOAD",
              documentId: createdDoc._id,
              outcome: "success",
              metadata: {
                originalName: validated.originalName,
                extension: validated.extension,
                fileSize: validated.fileSize,
                checksum,
              },
            },
            { session }
          );

          return createdDoc;
        });

        return sanitizeDocument(doc);
      } catch (dbErr) {
        try {
          await storageService.deletePrivateObject({ key: storageKey });
        } catch (cleanupErr) {
          if (process.env.NODE_ENV !== "test") {
            console.error("Compensating GridFS object cleanup failed", {
              code: cleanupErr?.code || "STORAGE_CLEANUP_FAILED",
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

      const activeShares = shares.filter(
        (share) => share.documentId && share.documentId.status === "active"
      );

      const ownerIds = [
        ...new Set(
          activeShares
            .map((share) => share.documentId.ownerId?.toString())
            .filter(Boolean)
        ),
      ];

      const ownerRecords = await Promise.all(
        ownerIds.map((id) => User.findById(id))
      );
      const ownerMap = new Map(
        ownerRecords
          .filter(Boolean)
          .map((owner) => [
            owner._id.toString(),
            {
              _id: owner._id.toString(),
              fullName: owner.fullName,
              username: owner.username,
              email: owner.email,
            },
          ])
      );

      return activeShares.map((share) => {
        const sanitized = sanitizeDocument(share.documentId);
        return {
          ...sanitized,
          owner: ownerMap.get(sanitized.ownerId) || null,
          shareId: share._id.toString(),
          permission: share.permission,
          sharedAt: share.createdAt,
        };
      });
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

      const object = await storageService.getPrivateObjectStream({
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

      const object = await storageService.getPrivateObjectStream({
        key: document.storageKey,
      });

      return {
        stream: object.stream,
        contentLength: object.contentLength ?? document.fileSize,
        contentType: document.mimeType,
      };
    },

    async softDeleteDocument({ user, document }) {
      if (!document || document.status !== "active") {
        throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
      }

      await runWithAuditTransaction(async (session) => {
        document.status = "deleted";
        document.deletedAt = new Date();
        await document.save(session ? { session } : undefined);

        await recordAuditEvent(
          {
            actorId: user?._id || document.ownerId,
            actorType: user?.accountRole || "user",
            action: "DOCUMENT_DELETE",
            documentId: document._id,
            outcome: "success",
          },
          { session }
        );
      });

      return sanitizeDocument(document);
    },
  };
}
