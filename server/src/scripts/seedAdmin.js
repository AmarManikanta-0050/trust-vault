import bcrypt from "bcrypt";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { getConfig } from "../config/environment.js";
import { User } from "../models/User.js";
import { recordAuditEvent, runWithAuditTransaction } from "../services/audit.service.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9_.-]{3,30}$/;

export async function seedAdminFromEnv(env = process.env) {
  const email = typeof env.ADMIN_EMAIL === "string" ? env.ADMIN_EMAIL.trim().toLowerCase() : "";
  const username = typeof env.ADMIN_USERNAME === "string" ? env.ADMIN_USERNAME.trim().toLowerCase() : "";
  const password = typeof env.ADMIN_PASSWORD === "string" ? env.ADMIN_PASSWORD : "";
  const fullName =
    typeof env.ADMIN_FULL_NAME === "string" && env.ADMIN_FULL_NAME.trim()
      ? env.ADMIN_FULL_NAME.trim()
      : "TrustVault Administrator";

  if (!EMAIL_REGEX.test(email)) {
    throw new Error("Valid ADMIN_EMAIL environment variable is required");
  }
  if (!USERNAME_REGEX.test(username)) {
    throw new Error("Valid ADMIN_USERNAME (3-30 chars) environment variable is required");
  }
  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw new Error(
      "ADMIN_PASSWORD must be 8-128 characters and include at least one letter and one number"
    );
  }

  const config = getConfig();
  const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);

  return runWithAuditTransaction(async (session) => {
    const existingQuery = User.findOne({ $or: [{ email }, { username }] });
    let user =
      session && typeof existingQuery?.session === "function"
        ? await existingQuery.session(session)
        : await existingQuery;

    let actionType = "ADMIN_ACCOUNT_CREATED";
    if (user) {
      actionType = "ADMIN_ACCOUNT_PROMOTED";
      user.email = email;
      user.username = username;
      user.fullName = fullName;
      user.passwordHash = passwordHash;
      user.accountRole = "admin";
      user.accountStatus = "active";
      user.emailVerified = true;
      await user.save(session ? { session } : undefined);
    } else {
      const payload = {
        fullName,
        username,
        email,
        passwordHash,
        accountRole: "admin",
        accountStatus: "active",
        emailVerified: true,
      };
      const created = session
        ? await User.create([payload], { session })
        : await User.create(payload);
      user = Array.isArray(created) ? created[0] : created;
    }

    await recordAuditEvent(
      {
        actorId: user._id,
        actorType: "system",
        action: actionType,
        targetUserId: user._id,
        outcome: "success",
        metadata: { username: user.username },
      },
      { session }
    );

    return {
      action: actionType,
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      accountRole: user.accountRole,
    };
  });
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isDirectExecution) {
  connectDatabase()
    .then(() => seedAdminFromEnv(process.env))
    .then((result) => {
      console.log(
        `Admin provisioning completed (${result.action}): ${result.username} <${result.email}>`
      );
    })
    .catch((err) => {
      console.error("Admin seeding failed:", err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDatabase();
    });
}
