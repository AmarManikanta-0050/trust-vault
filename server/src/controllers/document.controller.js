import { createDocumentService } from "../services/document.service.js";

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
  };
}
