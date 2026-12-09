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

function withAuditMeta(err, meta) {
  err.meta = meta;
  return err;
}

export async function resolveSessionContext(token) {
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

  const now = new Date();
  const session = await Session.findById(payload.sid);

  if (
    !session ||
    session.userId.toString() !== payload.sub ||
    session.status !== "active" ||
    session.revokedAt !== null ||
    session.expiresAt <= now
  ) {
    throw withAuditMeta(new UnauthorizedError("Please log in again"), {
      actorId: payload.sub,
    });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw withAuditMeta(new UnauthorizedError("Please log in again"), {
      actorId: null,
    });
  }

  if (user.accountStatus !== "active") {
    throw withAuditMeta(
      new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED"),
      {
        actorId: payload.sub,
        actorType: user.accountRole || "user",
      }
    );
  }

  return {
    user,
    session,
    auth: {
      userId: user._id.toString(),
      sessionId: session._id.toString(),
    },
  };
}

export async function authenticate(req, _res, next) {
  let actorId = null;
  let actorType = "anonymous";

  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    const context = await resolveSessionContext(token);

    req.user = context.user;
    req.session = context.session;
    req.auth = context.auth;

    return next();
  } catch (err) {
    const hasMetaActor = Boolean(err?.meta && "actorId" in err.meta);
    actorId = hasMetaActor ? err.meta.actorId : actorId;
    actorType = err?.meta?.actorType || actorType;
    if (!hasMetaActor && req.cookies?.[ACCESS_COOKIE_NAME]) {
      try {
        const decoded = verifyAccessToken(req.cookies[ACCESS_COOKIE_NAME]);
        if (mongoose.Types.ObjectId.isValid(decoded?.sub)) {
          actorId = decoded.sub;
        }
      } catch {
        // Keep null actorId for invalid/forged tokens.
      }
    }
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
