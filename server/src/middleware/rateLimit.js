import rateLimit from "express-rate-limit";
import { getConfig } from "../config/environment.js";

export function createLoginRateLimiter(overrides = {}) {
  const config = getConfig();
  const windowMs = overrides.windowMs ?? config.loginRateLimitWindowMs;
  const limit = overrides.limit ?? config.loginRateLimitMax;

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({
        success: false,
        message: "Too many login attempts. Please try again later.",
        code: "RATE_LIMITED",
      });
    },
  });
}
