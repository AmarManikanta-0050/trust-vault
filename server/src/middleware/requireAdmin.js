import { recordAuditEvent } from "../services/audit.service.js";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";

export async function requireAdmin(req, _res, next) {
  if (!req.user?._id) {
    return next(new UnauthorizedError("Authentication required"));
  }

  if (req.user.accountStatus !== "active") {
    return next(new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED"));
  }

  if (req.user.accountRole !== "admin") {
    try {
      await recordAuditEvent({
        actorId: req.user._id,
        actorType: req.user.accountRole || "user",
        action: "ACCESS_DENIED",
        documentId: null,
        outcome: "denied",
        reason: "Administrator access required",
        metadata: {
          method: req.method,
          path: req.originalUrl,
        },
      });
    } catch {
      // Never bypass admin authorization if audit persistence fails.
    }

    return next(
      new ForbiddenError("Administrator access required", "ADMIN_REQUIRED")
    );
  }

  return next();
}
