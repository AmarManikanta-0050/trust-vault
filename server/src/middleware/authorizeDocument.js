import mongoose from "mongoose";
import { recordAuditEvent } from "../services/audit.service.js";
import { authorizeDocumentAccess } from "../services/permission.service.js";

export function authorizeDocument(requiredPermission = "metadata") {
  return async (req, _res, next) => {
    try {
      const access = await authorizeDocumentAccess({
        user: req.user,
        documentId: req.params.id,
        requiredPermission,
      });

      req.document = access.document;
      req.documentAccess = access;
      return next();
    } catch (err) {
      const validDocumentId =
        req.params?.id && mongoose.Types.ObjectId.isValid(String(req.params.id))
          ? req.params.id
          : null;

      try {
        await recordAuditEvent({
          actorId: req.user?._id || null,
          actorType: req.user?.accountRole || "anonymous",
          action: "ACCESS_DENIED",
          documentId: validDocumentId,
          outcome: "denied",
          reason: err.message,
          metadata: {
            method: req.method,
            path: req.originalUrl,
            requiredPermission,
          },
        });
      } catch {
        // Always enforce authorization denial even if audit persistence fails.
      }

      return next(err);
    }
  };
}
