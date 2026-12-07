import {
  createDocumentService,
  sanitizeDocument,
} from "../services/document.service.js";
import { ServiceUnavailableError } from "../utils/errors.js";

function buildContentDisposition(type, originalName) {
  const safeAscii = String(originalName || "document")
    .replace(/[\r\n"\\]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_");
  const encoded = encodeURIComponent(String(originalName || "document"));
  return `${type}; filename="${safeAscii}"; filename*=UTF-8''${encoded}`;
}

function pipeDocumentStream({ req, res, next, stream }) {
  const handleClose = () => {
    if (!res.writableEnded && typeof stream.destroy === "function") {
      stream.destroy();
    }
  };

  res.on("close", handleClose);
  stream.on("error", () => {
    res.off("close", handleClose);
    if (!res.headersSent) {
      return next(
        new ServiceUnavailableError("Document service temporarily unavailable")
      );
    }
    res.destroy();
  });
  stream.on("end", () => {
    res.off("close", handleClose);
  });

  if (req.aborted) {
    handleClose();
    return;
  }

  stream.pipe(res);
}

export function createDocumentController(options = {}) {
  const documentService =
    options.documentService ||
    createDocumentService({
      storageService: options.storageService,
      s3Client: options.s3Client,
    });

  return {
    async upload(req, res, next) {
      try {
        const document = await documentService.uploadDocument({
          user: req.user,
          file: req.file,
        });

        return res.status(201).json({
          success: true,
          message: "Document uploaded successfully",
          data: { document },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listOwned(req, res, next) {
      try {
        const documents = await documentService.listOwnedDocuments({
          user: req.user,
        });

        return res.status(200).json({
          success: true,
          message: "Owned documents retrieved",
          data: { documents },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listShared(req, res, next) {
      try {
        const documents = await documentService.listSharedDocuments({
          user: req.user,
        });

        return res.status(200).json({
          success: true,
          message: "Shared documents retrieved",
          data: { documents },
        });
      } catch (err) {
        return next(err);
      }
    },

    async getById(req, res, next) {
      try {
        return res.status(200).json({
          success: true,
          message: "Document retrieved",
          data: {
            document: {
              ...sanitizeDocument(req.document),
              accessRole: req.documentAccess.accessRole,
              permission: req.documentAccess.permission,
            },
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async preview(req, res, next) {
      try {
        const result = await documentService.getPreviewStream({
          document: req.document,
        });

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-store, private");

        if (!result.supported) {
          return res.status(200).json({
            success: true,
            message:
              "Preview is restricted for this Office document format; download permission is required to access the original file.",
            data: {
              previewSupported: false,
              restricted: true,
              extension: req.document.extension,
              mimeType: req.document.mimeType,
              document: result.document,
            },
          });
        }

        res.setHeader("Content-Type", result.contentType);
        res.setHeader(
          "Content-Disposition",
          buildContentDisposition("inline", req.document.originalName)
        );
        if (Number.isFinite(result.contentLength)) {
          res.setHeader("Content-Length", String(result.contentLength));
        }

        return pipeDocumentStream({ req, res, next, stream: result.stream });
      } catch (err) {
        return next(err);
      }
    },

    async download(req, res, next) {
      try {
        const result = await documentService.getDownloadStream({
          document: req.document,
        });

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "no-store, private");
        res.setHeader("Content-Type", result.contentType);
        res.setHeader(
          "Content-Disposition",
          buildContentDisposition("attachment", req.document.originalName)
        );
        if (Number.isFinite(result.contentLength)) {
          res.setHeader("Content-Length", String(result.contentLength));
        }

        return pipeDocumentStream({ req, res, next, stream: result.stream });
      } catch (err) {
        return next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const document = await documentService.softDeleteDocument({
          document: req.document,
        });

        return res.status(200).json({
          success: true,
          message: "Document deleted successfully",
          data: { document },
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
