import mongoose from "mongoose";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import { ACCESS_COOKIE_NAME, verifyAccessToken } from "../utils/token.js";

export async function authenticate(req, _res, next) {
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
      throw new UnauthorizedError("Please log in again");
    }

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
    return next(err);
  }
}
