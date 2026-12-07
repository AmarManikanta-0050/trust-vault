import bcrypt from "bcrypt";
import { getConfig } from "../config/environment.js";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from "../utils/errors.js";
import {
  generateOpaqueToken,
  hashToken,
  signAccessToken,
} from "../utils/token.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9_.-]{3,30}$/;
// Valid bcrypt digest used when an account does not exist to equalize verification work.
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu6N7aS6x6Q4x1tY8n1qX7J9fM8r3e9yK";

export function sanitizeUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    accountRole: user.accountRole,
    emailVerified: user.emailVerified,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function validateRegistrationInput(payload) {
  if (!payload || typeof payload !== "object") {
    throw new BadRequestError("Request body is required", "VALIDATION_ERROR");
  }

  const fullName =
    typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const username =
    typeof payload.username === "string"
      ? payload.username.trim().toLowerCase()
      : "";
  const email =
    typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const confirmPassword = payload.confirmPassword;

  if (fullName.length < 2 || fullName.length > 100) {
    throw new BadRequestError(
      "Full name must be between 2 and 100 characters",
      "VALIDATION_ERROR"
    );
  }

  if (!USERNAME_REGEX.test(username)) {
    throw new BadRequestError(
      "Username must be 3-30 characters and contain only letters, numbers, '.', '_', or '-'",
      "VALIDATION_ERROR"
    );
  }

  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    throw new BadRequestError(
      "A valid email address is required",
      "VALIDATION_ERROR"
    );
  }

  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw new BadRequestError(
      "Password must be 8-128 characters and include at least one letter and one number",
      "VALIDATION_ERROR"
    );
  }

  if (confirmPassword !== undefined && confirmPassword !== password) {
    throw new BadRequestError(
      "Password confirmation does not match",
      "VALIDATION_ERROR"
    );
  }

  return { fullName, username, email, password };
}

export async function registerUser(payload) {
  const { fullName, username, email, password } =
    validateRegistrationInput(payload);
  const config = getConfig();

  const existing = await User.findOne({
    $or: [{ email }, { username }],
  }).lean();

  if (existing) {
    throw new ConflictError("Email or username is already registered");
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);

  // Public registration always assigns "user" and never reads client-supplied role/status flags.
  const user = await User.create({
    fullName,
    username,
    email,
    passwordHash,
    accountRole: "user",
    emailVerified: false,
    accountStatus: "active",
  });

  return sanitizeUser(user);
}

export async function loginUser(payload) {
  if (!payload || typeof payload !== "object") {
    throw new BadRequestError("Request body is required", "VALIDATION_ERROR");
  }

  const rawIdentifier =
    payload.identifier ??
    payload.emailOrUsername ??
    payload.email ??
    payload.username;
  const identifier =
    typeof rawIdentifier === "string" ? rawIdentifier.trim().toLowerCase() : "";
  const password = typeof payload.password === "string" ? payload.password : "";

  if (!identifier || !password) {
    throw new BadRequestError(
      "Email or username and password are required",
      "VALIDATION_ERROR"
    );
  }

  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).select("+passwordHash");

  if (!user) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.accountStatus !== "active") {
    throw new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED");
  }

  const config = getConfig();
  const rawRefreshToken = generateOpaqueToken(48);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000
  );

  const session = await Session.create({
    userId: user._id,
    refreshTokenHash: hashToken(rawRefreshToken),
    status: "active",
    expiresAt,
    revokedAt: null,
  });

  const accessToken = signAccessToken({
    userId: user._id,
    sessionId: session._id,
    accountRole: user.accountRole,
  });

  return {
    user: sanitizeUser(user),
    session,
    accessToken,
  };
}

export async function logoutSession(session) {
  if (!session?._id) {
    return;
  }

  await Session.updateOne(
    { _id: session._id, status: "active" },
    { $set: { status: "revoked", revokedAt: new Date() } }
  );
}
