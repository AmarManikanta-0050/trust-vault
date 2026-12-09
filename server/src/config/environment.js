import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, "../../.env");

dotenv.config({ path: envPath, quiet: true });

const parsePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const ALLOWED_COOKIE_SAME_SITE = new Set(["lax", "strict", "none"]);

const parseCookieSameSite = ({ rawValue, nodeEnv, cookieSecure }) => {
  let sameSite;
  if (rawValue !== undefined && String(rawValue).trim() !== "") {
    sameSite = String(rawValue).trim().toLowerCase();
    if (!ALLOWED_COOKIE_SAME_SITE.has(sameSite)) {
      throw new Error(
        "COOKIE_SAME_SITE must be one of 'lax', 'strict', or 'none'"
      );
    }
  } else {
    sameSite = nodeEnv === "production" && cookieSecure ? "none" : "lax";
  }

  if (sameSite === "none" && !cookieSecure) {
    throw new Error(
      "COOKIE_SECURE must be true when COOKIE_SAME_SITE is 'none'"
    );
  }

  return sameSite;
};

const DEFAULT_ALLOWED_ORIGINS = [
  "https://trust-vault-tawny.vercel.app",
  "http://localhost:5173",
];

const normalizeOrigin = (origin) =>
  String(origin || "")
    .trim()
    .replace(/\/+$/, "");

export function getConfig() {
  const nodeEnv = process.env.NODE_ENV || "development";
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const configuredOrigins = clientUrl
    .split(",")
    .map(normalizeOrigin)
    .filter((origin) => origin && origin !== "*");
  const allowedOrigins = Array.from(
    new Set([...DEFAULT_ALLOWED_ORIGINS, ...configuredOrigins])
  );

  const cookieSecure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : nodeEnv === "production";
  const cookieSameSite = parseCookieSameSite({
    rawValue: process.env.COOKIE_SAME_SITE,
    nodeEnv,
    cookieSecure,
  });

  return {
    nodeEnv,
    port: parsePositiveInt(process.env.PORT, 5000),
    mongoUri: process.env.MONGODB_URI || "",
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "",
    jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    sessionTtlDays: parsePositiveInt(process.env.SESSION_TTL_DAYS, 7),
    bcryptSaltRounds: parsePositiveInt(process.env.BCRYPT_SALT_ROUNDS, 12),
    clientUrl,
    allowedOrigins,
    cookieSecure,
    cookieSameSite,
    loginRateLimitWindowMs: parsePositiveInt(
      process.env.LOGIN_RATE_LIMIT_WINDOW_MS,
      15 * 60 * 1000
    ),
    loginRateLimitMax: parsePositiveInt(process.env.LOGIN_RATE_LIMIT_MAX, 10),
    gridFsBucketName: process.env.GRIDFS_BUCKET_NAME || "trustvault_files",
  };
}

export function validateStartupConfig() {
  const config = getConfig();
  const missing = [];

  if (!config.mongoUri) {
    missing.push("MONGODB_URI");
  }
  if (!config.jwtAccessSecret) {
    missing.push("JWT_ACCESS_SECRET");
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }

  return config;
}
