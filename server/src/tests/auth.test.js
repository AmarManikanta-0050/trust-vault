import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { getConfig, validateStartupConfig } from "../config/environment.js";
import { validateStorageConfig } from "../config/storage.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { createLoginRateLimiter } from "../middleware/rateLimit.js";
import { AuditEvent } from "../models/AuditEvent.js";
import { AuditHead } from "../models/AuditHead.js";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import { ACCESS_COOKIE_NAME, signAccessToken } from "../utils/token.js";

function setupInMemoryStore() {
  const users = [];
  const sessions = [];
  const auditEvents = [];
  let auditHead = null;

  const matchUserOr = (query, user) => {
    if (!query) return true;
    if (query.$or) {
      return query.$or.some((clause) => matchUserOr(clause, user));
    }
    return Object.entries(query).every(([key, value]) => user[key] === value);
  };

  vi.spyOn(AuditHead, "findById").mockImplementation(async (id) => {
    return auditHead && auditHead._id === id ? auditHead : null;
  });

  vi.spyOn(AuditHead, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    auditHead = new AuditHead(payload);
    return auditHead;
  });

  vi.spyOn(AuditHead, "findOneAndUpdate").mockImplementation(
    async (filter, update) => {
      if (!auditHead || auditHead._id !== filter._id) return null;
      if (
        filter.latestSequence !== undefined &&
        auditHead.latestSequence !== filter.latestSequence
      ) {
        return null;
      }
      Object.assign(auditHead, update.$set || {});
      return auditHead;
    }
  );

  vi.spyOn(AuditEvent, "findOne").mockImplementation(async (filter) => {
    return auditEvents.find((e) => e.eventId === filter?.eventId) || null;
  });

  vi.spyOn(AuditEvent, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    const evt = new AuditEvent(payload);
    const err = evt.validateSync();
    if (err) throw err;
    auditEvents.push(evt);
    return Array.isArray(data) ? [evt] : evt;
  });

  vi.spyOn(User, "findOne").mockImplementation((query) => {
    const matched = users.find((u) => matchUserOr(query, u)) || null;
    return {
      select: async () => matched,
      lean: async () => (matched ? matched.toObject() : null),
      then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
    };
  });

  vi.spyOn(User, "create").mockImplementation(async (data) => {
    const duplicate = users.find(
      (u) => u.email === data.email || u.username === data.username
    );
    if (duplicate) {
      const dupErr = new Error("Duplicate key");
      dupErr.code = 11000;
      dupErr.keyPattern = { email: 1 };
      throw dupErr;
    }

    const user = new User(data);
    const err = user.validateSync();
    if (err) throw err;
    user.createdAt = new Date();
    user.updatedAt = new Date();
    users.push(user);
    return user;
  });

  vi.spyOn(User, "findById").mockImplementation(async (id) => {
    return users.find((u) => u._id.toString() === String(id)) || null;
  });

  vi.spyOn(Session, "create").mockImplementation(async (data) => {
    const session = new Session(data);
    const err = session.validateSync();
    if (err) throw err;
    sessions.push(session);
    return session;
  });

  vi.spyOn(Session, "findById").mockImplementation(async (id) => {
    return sessions.find((s) => s._id.toString() === String(id)) || null;
  });

  vi.spyOn(Session, "updateOne").mockImplementation(async (filter, update) => {
    const session = sessions.find(
      (s) =>
        s._id.toString() === String(filter._id) &&
        (!filter.status || s.status === filter.status)
    );
    if (!session) return { modifiedCount: 0 };
    Object.assign(session, update.$set || {});
    return { modifiedCount: 1 };
  });

  return { users, sessions };
}

describe("Authentication API, Session Revocation, Rate Limiting, and Error Handling", () => {
  let store;

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.JWT_ACCESS_SECRET = "test-only-jwt-secret-at-least-32-characters";
    process.env.BCRYPT_SALT_ROUNDS = "4";
    process.env.CLIENT_URL = "http://localhost:5173";
    delete process.env.COOKIE_SECURE;
    delete process.env.COOKIE_SAME_SITE;
    store = setupInMemoryStore();
  });

  afterEach(() => {
    delete process.env.COOKIE_SECURE;
    delete process.env.COOKIE_SAME_SITE;
    process.env.NODE_ENV = "test";
    vi.restoreAllMocks();
  });

  it("registers a normal user, ignores client-supplied admin role, and hashes password", async () => {
    const app = createApp();

    const res = await request(app).post("/api/auth/register").send({
      fullName: "Alice Tester",
      username: "AliceTester",
      email: "Alice@Test.com",
      password: "Password123!",
      confirmPassword: "Password123!",
      accountRole: "admin",
      emailVerified: true,
      accountStatus: "disabled",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.accountRole).toBe("user");
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(res.body.data.user.accountStatus).toBe("active");
    expect(res.body.data.user.username).toBe("alicetester");
    expect(res.body.data.user.email).toBe("alice@test.com");
    expect(res.body.data.user.passwordHash).toBeUndefined();

    expect(store.users).toHaveLength(1);
    expect(store.users[0].accountRole).toBe("user");
    expect(store.users[0].passwordHash).not.toBe("Password123!");
    expect(store.users[0].passwordHash.startsWith("$2")).toBe(true);
  });

  it("rejects duplicate registration and password confirmation mismatches", async () => {
    const app = createApp();

    const mismatch = await request(app).post("/api/auth/register").send({
      fullName: "Bob Tester",
      username: "bobtester",
      email: "bob@test.com",
      password: "Password123!",
      confirmPassword: "Different123!",
    });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.success).toBe(false);

    await request(app).post("/api/auth/register").send({
      fullName: "Bob Tester",
      username: "bobtester",
      email: "bob@test.com",
      password: "Password123!",
    });

    const duplicate = await request(app).post("/api/auth/register").send({
      fullName: "Bob Clone",
      username: "bob2",
      email: "BOB@test.com",
      password: "Password123!",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("CONFLICT");
  });

  it("allows newly registered users to log in immediately using HttpOnly SameSite=Lax cookies", async () => {
    const app = createApp();

    await request(app).post("/api/auth/register").send({
      fullName: "Immediate User",
      username: "immediateuser",
      email: "immediate@test.com",
      password: "Password123!",
    });

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "immediate@test.com",
      password: "Password123!",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.user.email).toBe("immediate@test.com");
    expect(loginRes.body.data.accessToken).toBeUndefined();

    const setCookieHeader = loginRes.headers["set-cookie"]?.[0] || "";
    expect(setCookieHeader).toContain(`${ACCESS_COOKIE_NAME}=`);
    expect(setCookieHeader).toContain("HttpOnly");
    expect(setCookieHeader).toContain("SameSite=Lax");

    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0].status).toBe("active");
    expect(store.sessions[0].refreshTokenHash).toHaveLength(64);

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [setCookieHeader]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.username).toBe("immediateuser");
    expect(meRes.body.data.user.passwordHash).toBeUndefined();
  });

  it("immediately blocks /api/auth/me after /api/auth/logout revokes the DB session", async () => {
    const app = createApp();
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      fullName: "Revoke Tester",
      username: "revoketester",
      email: "revoke@test.com",
      password: "Password123!",
    });

    const loginRes = await agent.post("/api/auth/login").send({
      username: "revoketester",
      password: "Password123!",
    });
    const staleCookie = loginRes.headers["set-cookie"]?.[0];

    const meBeforeLogout = await agent.get("/api/auth/me");
    expect(meBeforeLogout.status).toBe(200);

    const logoutRes = await agent.post("/api/auth/logout");
    expect(logoutRes.status).toBe(200);
    expect(store.sessions[0].status).toBe("revoked");
    expect(store.sessions[0].revokedAt).toBeInstanceOf(Date);

    // Replaying the previously captured cookie must fail closed because Session is revoked in DB.
    const replayRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [staleCookie]);
    expect(replayRes.status).toBe(401);
  });

  it("verifies both Session expiry and User accountStatus on protected requests", async () => {
    const app = createApp();
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      fullName: "Status Tester",
      username: "statustester",
      email: "status@test.com",
      password: "Password123!",
    });

    await agent.post("/api/auth/login").send({
      email: "status@test.com",
      password: "Password123!",
    });

    // Disabled user must be blocked on protected routes even with an active Session.
    store.users[0].accountStatus = "disabled";
    const disabledRes = await agent.get("/api/auth/me");
    expect(disabledRes.status).toBe(403);
    expect(disabledRes.body.code).toBe("ACCOUNT_DISABLED");

    // Re-enable user, expire DB session, confirm protected route fails closed.
    store.users[0].accountStatus = "active";
    store.sessions[0].expiresAt = new Date(Date.now() - 1000);
    const expiredSessionRes = await agent.get("/api/auth/me");
    expect(expiredSessionRes.status).toBe(401);

    // Forged token fails closed.
    const forgedRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${ACCESS_COOKIE_NAME}=forged.jwt.token`]);
    expect(forgedRes.status).toBe(401);

    // Token signed with valid secret pointing to nonexistent session fails closed.
    const orphanToken = signAccessToken({
      userId: store.users[0]._id,
      sessionId: "507f1f77bcf86cd799439011",
      accountRole: "user",
    });
    const orphanRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${ACCESS_COOKIE_NAME}=${orphanToken}`]);
    expect(orphanRes.status).toBe(401);
  });

  it("enforces rate limiting on /api/auth/login", async () => {
    const app = createApp({
      loginRateLimiter: createLoginRateLimiter({
        windowMs: 60_000,
        limit: 2,
      }),
    });

    await request(app).post("/api/auth/register").send({
      fullName: "Rate Tester",
      username: "ratetester",
      email: "rate@test.com",
      password: "Password123!",
    });

    const attempt1 = await request(app)
      .post("/api/auth/login")
      .send({ email: "rate@test.com", password: "WrongPassword1" });
    expect(attempt1.status).toBe(401);

    const attempt2 = await request(app)
      .post("/api/auth/login")
      .send({ email: "rate@test.com", password: "WrongPassword1" });
    expect(attempt2.status).toBe(401);

    const attempt3 = await request(app)
      .post("/api/auth/login")
      .send({ email: "rate@test.com", password: "Password123!" });
    expect(attempt3.status).toBe(429);
    expect(attempt3.body).toEqual({
      success: false,
      message: "Too many login attempts. Please try again later.",
      code: "RATE_LIMITED",
    });
  });

  it("rejects unknown accounts uniformly and blocks disabled users at login", async () => {
    const app = createApp();

    const unknownRes = await request(app).post("/api/auth/login").send({
      email: "nobody@test.com",
      password: "Password123!",
    });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.message).toBe("Invalid email or password");

    await request(app).post("/api/auth/register").send({
      fullName: "Disabled Login User",
      username: "disabledlogin",
      email: "disabled@test.com",
      password: "Password123!",
    });

    const wrongPassRes = await request(app).post("/api/auth/login").send({
      username: "  DISABLEDLOGIN ",
      password: "WrongPassword123!",
    });
    expect(wrongPassRes.status).toBe(401);
    expect(wrongPassRes.body.message).toBe("Invalid email or password");

    store.users[0].accountStatus = "disabled";
    const disabledLoginRes = await request(app).post("/api/auth/login").send({
      username: "disabledlogin",
      password: "Password123!",
    });
    expect(disabledLoginRes.status).toBe(403);
    expect(disabledLoginRes.body.code).toBe("ACCOUNT_DISABLED");
  });

  it("never leaks stack traces, connection strings, or secrets via centralized error handling", async () => {
    const app = createApp();

    const invalidJson = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"broken":');
    expect(invalidJson.status).toBe(400);
    expect(invalidJson.body.stack).toBeUndefined();

    const notFound = await request(app).get("/api/does-not-exist");
    expect(notFound.status).toBe(404);
    expect(notFound.body.stack).toBeUndefined();

    // Direct error-handler check with an unexpected internal error containing secrets.
    const testApp = express();
    testApp.get("/boom", (_req, _res, next) => {
      next(
        new Error(
          "mongodb+srv://admin:supersecret@cluster.example.net/trustvault JWT_ACCESS_SECRET=secret123"
        )
      );
    });
    testApp.use(errorHandler);

    const boomRes = await request(testApp).get("/boom");
    expect(boomRes.status).toBe(500);
    expect(boomRes.body).toEqual({
      success: false,
      message: "Internal server error",
      code: "INTERNAL_ERROR",
    });
    expect(JSON.stringify(boomRes.body)).not.toContain("supersecret");
    expect(JSON.stringify(boomRes.body)).not.toContain("mongodb+srv");
    expect(JSON.stringify(boomRes.body)).not.toContain("JWT_ACCESS_SECRET");
  });

  it("fails closed when required startup or GridFS database environment variables are missing", () => {
    delete process.env.MONGODB_URI;
    delete process.env.JWT_ACCESS_SECRET;
    expect(() => validateStartupConfig()).toThrow(
      /MONGODB_URI.*JWT_ACCESS_SECRET/
    );
    expect(() => validateStorageConfig()).toThrow(/MONGODB_URI/);

    process.env.MONGODB_URI = "mongodb://localhost:27017/trustvault";
    expect(validateStorageConfig()).toEqual({
      provider: "mongodb-gridfs",
      bucketName: "trustvault_files",
    });
  });

  it("issues Secure SameSite=None cookies in cross-origin production and fails closed on invalid cookie policy", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/trustvault";
    process.env.NODE_ENV = "production";
    process.env.CLIENT_URL = "https://trustvault.vercel.app";

    const prodConfig = getConfig();
    expect(prodConfig.cookieSecure).toBe(true);
    expect(prodConfig.cookieSameSite).toBe("none");

    const app = createApp();
    await request(app).post("/api/auth/register").send({
      fullName: "Prod Cookie User",
      username: "prodcookie",
      email: "prodcookie@trustvault.test",
      password: "Password123!",
    });

    const loginRes = await request(app)
      .post("/api/auth/login")
      .set("Origin", "https://trustvault.vercel.app")
      .send({
        email: "prodcookie@trustvault.test",
        password: "Password123!",
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    const setCookieHeader = loginRes.headers["set-cookie"]?.[0] || "";
    expect(setCookieHeader).toContain("HttpOnly");
    expect(setCookieHeader).toContain("Secure");
    expect(setCookieHeader).toContain("SameSite=None");

    process.env.COOKIE_SAME_SITE = "invalid";
    expect(() => validateStartupConfig()).toThrow(/COOKIE_SAME_SITE/);

    process.env.COOKIE_SAME_SITE = "none";
    process.env.COOKIE_SECURE = "false";
    expect(() => validateStartupConfig()).toThrow(/COOKIE_SECURE/);
  });

  it("allows normalized Vercel and local CORS origins while rejecting unlisted origins with 403", async () => {
    process.env.CLIENT_URL = "https://trust-vault-tawny.vercel.app/";
    const app = createApp();

    const vercelRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://trust-vault-tawny.vercel.app");
    expect(vercelRes.status).toBe(200);
    expect(vercelRes.headers["access-control-allow-origin"]).toBe(
      "https://trust-vault-tawny.vercel.app"
    );
    expect(vercelRes.headers["access-control-allow-credentials"]).toBe("true");

    const localRes = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5173");
    expect(localRes.status).toBe(200);
    expect(localRes.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173"
    );

    const evilRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(evilRes.status).toBe(403);
    expect(evilRes.body.code).toBe("CORS_FORBIDDEN");
  });

  it("returns authenticated session status safely on GET /api/auth/session without 401 console errors", async () => {
    const app = createApp();

    const guestRes = await request(app).get("/api/auth/session");
    expect(guestRes.status).toBe(200);
    expect(guestRes.body.data).toEqual({ authenticated: false, user: null });

    const invalidRes = await request(app)
      .get("/api/auth/session")
      .set("Cookie", [`${ACCESS_COOKIE_NAME}=forged.jwt.token`]);
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body.data).toEqual({ authenticated: false, user: null });

    await request(app).post("/api/auth/register").send({
      fullName: "Session Probe",
      username: "sessionprobe",
      email: "sessionprobe@trustvault.test",
      password: "Password123!",
    });
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "sessionprobe@trustvault.test",
      password: "Password123!",
    });
    const cookie = loginRes.headers["set-cookie"][0];

    const activeRes = await request(app)
      .get("/api/auth/session")
      .set("Cookie", [cookie]);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.authenticated).toBe(true);
    expect(activeRes.body.data.user.email).toBe("sessionprobe@trustvault.test");

    await request(app).post("/api/auth/logout").set("Cookie", [cookie]);
    const revokedRes = await request(app)
      .get("/api/auth/session")
      .set("Cookie", [cookie]);
    expect(revokedRes.status).toBe(200);
    expect(revokedRes.body.data).toEqual({ authenticated: false, user: null });
  });
});
