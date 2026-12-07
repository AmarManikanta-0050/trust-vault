import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";

export function requireVerified(req, _res, next) {
  if (!req.user?._id) {
    return next(new UnauthorizedError("Authentication required"));
  }

  if (req.user.accountStatus !== "active") {
    return next(new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED"));
  }

  if (req.user.emailVerified !== true) {
    return next(
      new ForbiddenError("Verify your email first", "EMAIL_NOT_VERIFIED")
    );
  }

  return next();
}
