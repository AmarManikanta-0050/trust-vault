import mongoose from "mongoose";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import { ACCESS_COOKIE_NAME, verifyAccessToken } from "../utils/token.js";

function extractDocumentIdFromUrl(url = "") {
  const match = String(url).match(/\/api\/documents\/([a-fA-F0-9]{24})(?:\/|\?|$)/);
  return match ? match[1] : null;
}

export async function authenticate(req, _res, next) {
  let actorId = null;
  let actorType = "anonymous";

  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token || typeof token !== "string") {
      throw new UnauthorizedError("Authentication required");
    }

    const payload = verifyAccessToken(token);

    if (
      !mongoose.Types.ObjectId.isValid(payload.sub) ||
      !mongoose.Types.ObjectId.isValid(payload.sid)
    ) {
      throw new UnauthorizedError("Please log in again");
    }

    actorId = payload.sub;
    const now = new Date();
    const session = await Session.findById(payload.sid);

    if (
      !session ||
      session.userId.toString() !== payload.sub ||
      session.status !== "active" ||
      session.revokedAt !== null ||
      session.expiresAt <= now
    ) {
      throw new UnauthorizedError("Please log in again");
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      actorId = null;
      throw new UnauthorizedError("Please log in again");
    }

    actorType = user.accountRole || "user";
    if (user.accountStatus !== "active") {
      throw new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED");
    }

    req.user = user;
    req.session = session;
    req.auth = {
      userId: user._id.toString(),
      sessionId: session._id.toString(),
    };

    return next();
  } catch (err) {
    try {
      await recordAuditEvent({
        actorId,
        actorType,
        action: "ACCESS_DENIED",
        documentId: extractDocumentIdFromUrl(req.originalUrl),
        outcome: "denied",
        reason: err.message,
        metadata: {
          method: req.method,
          path: req.originalUrl,
        },
      });
    } catch {
      // Never suppress authentication rejection if audit persistence fails.
    }
    return next(err);
  }
}
