import { Router } from "express";
import { createDocumentController } from "../controllers/document.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { uploadDocumentMiddleware } from "../utils/fileValidation.js";

export function createDocumentRouter(options = {}) {
  const router = Router();
  const controller = createDocumentController({
    documentService: options.documentService,
    storageService: options.storageService,
    s3Client: options.s3Client,
  });

  router.use(authenticate);

  router.post("/", uploadDocumentMiddleware, controller.upload);
  router.get("/owned", controller.listOwned);
  router.get("/shared", controller.listShared);

  return router;
}
