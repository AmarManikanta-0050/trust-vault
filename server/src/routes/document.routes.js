import { Router } from "express";
import { createDocumentController } from "../controllers/document.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeDocument } from "../middleware/authorizeDocument.js";
import { uploadDocumentMiddleware } from "../utils/fileValidation.js";
import { createShareRouter } from "./share.routes.js";

export function createDocumentRouter(options = {}) {
  const router = Router();
  const controller = createDocumentController({
    documentService: options.documentService,
    storageService: options.storageService,
    gridFsBucket: options.gridFsBucket,
  });

  router.use(authenticate);

  router.post("/", uploadDocumentMiddleware, controller.upload);
  router.get("/owned", controller.listOwned);
  router.get("/shared", controller.listShared);

  router.get("/:id", authorizeDocument("metadata"), controller.getById);
  router.get("/:id/preview", authorizeDocument("preview"), controller.preview);
  router.get("/:id/download", authorizeDocument("download"), controller.download);
  router.delete("/:id", authorizeDocument("owner"), controller.remove);

  router.use("/:id/shares", createShareRouter());

  return router;
}
