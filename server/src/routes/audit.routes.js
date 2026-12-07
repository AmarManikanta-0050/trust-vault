import { Router } from "express";
import {
  getDocumentAudit,
  getMyDocumentsAudit,
} from "../controllers/audit.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireVerified } from "../middleware/requireVerified.js";

export function createAuditRouter() {
  const router = Router();

  router.use(authenticate);
  router.use(requireVerified);

  // Append-only read interface: zero PUT, PATCH, or DELETE routes exist for audit records.
  router.get("/my-documents", getMyDocumentsAudit);
  router.get("/documents/:id", getDocumentAudit);

  return router;
}
