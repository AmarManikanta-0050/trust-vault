import { Router } from "express";
import {
  getAuditLogs,
  getAuditVerification,
  getUsers,
  patchUserStatus,
  postAdminDocumentDelete,
  postAdminDocumentRevoke,
  postAdminDocumentShare,
} from "../controllers/admin.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireAdmin } from "../middleware/requireAdmin.js";

export function createAdminRouter() {
  const router = Router();

  router.use(authenticate);
  router.use(requireAdmin);

  router.get("/users", getUsers);
  router.patch("/users/:id/status", patchUserStatus);

  // Read-only audit endpoints: zero PUT, PATCH, or DELETE endpoints exist for audit records.
  router.get("/audit", getAuditLogs);
  router.get("/audit/verify", getAuditVerification);

  router.post("/documents/:id/share", postAdminDocumentShare);
  router.post("/documents/:id/revoke", postAdminDocumentRevoke);
  router.post("/documents/:id/delete", postAdminDocumentDelete);

  return router;
}
