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
import { recordAuditEvent, runWithAuditTransaction } from "./audit.service.js";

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
  const user = await runWithAuditTransaction(async (session) => {
    const userPayload = {
      fullName,
      username,
      email,
      passwordHash,
      accountRole: "user",
      emailVerified: false,
      accountStatus: "active",
    };
    const created = session
      ? await User.create([userPayload], { session })
      : await User.create(userPayload);
    const createdUser = Array.isArray(created) ? created[0] : created;

    await recordAuditEvent(
      {
        actorId: createdUser._id,
        actorType: "user",
        action: "USER_REGISTER",
        outcome: "success",
        metadata: { username: createdUser.username },
      },
      { session }
    );

    return createdUser;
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
    await recordAuditEvent({
      actorId: null,
      actorType: "anonymous",
      action: "AUTH_LOGIN_FAILED",
      outcome: "failure",
      reason: "Invalid credentials",
      metadata: { submittedIdentifier: identifier },
    });
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    await recordAuditEvent({
      actorId: user._id,
      actorType: user.accountRole || "user",
      action: "AUTH_LOGIN_FAILED",
      outcome: "failure",
      reason: "Invalid credentials",
      metadata: { submittedIdentifier: identifier },
    });
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.accountStatus !== "active") {
    await recordAuditEvent({
      actorId: user._id,
      actorType: user.accountRole || "user",
      action: "AUTH_LOGIN_FAILED",
      outcome: "denied",
      reason: "Account is disabled",
      metadata: { submittedIdentifier: identifier },
    });
    throw new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED");
  }

  const config = getConfig();
  const rawRefreshToken = generateOpaqueToken(48);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000
  );

  const session = await runWithAuditTransaction(async (dbSession) => {
    const sessionPayload = {
      userId: user._id,
      refreshTokenHash: hashToken(rawRefreshToken),
      status: "active",
      expiresAt,
      revokedAt: null,
    };
    const created = dbSession
      ? await Session.create([sessionPayload], { session: dbSession })
      : await Session.create(sessionPayload);
    const createdSession = Array.isArray(created) ? created[0] : created;

    await recordAuditEvent(
      {
        actorId: user._id,
        actorType: user.accountRole || "user",
        action: "AUTH_LOGIN",
        outcome: "success",
        metadata: { sessionId: createdSession._id.toString() },
      },
      { session: dbSession }
    );

    return createdSession;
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

export async function logoutSession(session, user = null) {
  if (!session?._id) {
    return;
  }

  await runWithAuditTransaction(async (dbSession) => {
    await Session.updateOne(
      { _id: session._id, status: "active" },
      { $set: { status: "revoked", revokedAt: new Date() } },
      dbSession ? { session: dbSession } : undefined
    );

    await recordAuditEvent(
      {
        actorId: user?._id || session.userId,
        actorType: user?.accountRole || "user",
        action: "AUTH_LOGOUT",
        outcome: "success",
        metadata: { sessionId: session._id.toString() },
      },
      { session: dbSession }
    );
  });
}
