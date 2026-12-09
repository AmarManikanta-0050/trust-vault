import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { getConfig } from "../config/environment.js";
import { InternalServerError, UnauthorizedError } from "./errors.js";

export const ACCESS_COOKIE_NAME = "tv_access_token";

export function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

export function signAccessToken({ userId, sessionId, accountRole }) {
  const config = getConfig();
  if (!config.jwtAccessSecret) {
    throw new InternalServerError("Authentication service configuration error");
  }

  return jwt.sign(
    {
      sub: String(userId),
      sid: String(sessionId),
      role: accountRole,
    },
    config.jwtAccessSecret,
    {
      algorithm: "HS256",
      expiresIn: config.jwtAccessExpiresIn,
    }
  );
}

export function verifyAccessToken(token) {
  const config = getConfig();
  if (!config.jwtAccessSecret) {
    throw new InternalServerError("Authentication service configuration error");
  }

  try {
    const payload = jwt.verify(token, config.jwtAccessSecret, {
      algorithms: ["HS256"],
    });

    if (
      !payload ||
      typeof payload !== "object" ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string"
    ) {
      throw new UnauthorizedError("Please log in again");
    }

    return payload;
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof InternalServerError) {
      throw err;
    }
    throw new UnauthorizedError("Please log in again");
  }
}

function buildBaseCookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: "/",
  };
}

export function getAuthCookieOptions() {
  const config = getConfig();
  return {
    ...buildBaseCookieOptions(config),
    maxAge: config.sessionTtlDays * 24 * 60 * 60 * 1000,
  };
}

export function getClearAuthCookieOptions() {
  const config = getConfig();
  return buildBaseCookieOptions(config);
}
