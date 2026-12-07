import { Readable, Writable } from "node:stream";
import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { AuditEvent } from "../models/AuditEvent.js";
import { AuditHead } from "../models/AuditHead.js";
import { Document } from "../models/Document.js";
import { Session } from "../models/Session.js";
import { Share } from "../models/Share.js";
import { User } from "../models/User.js";
import { seedAdminFromEnv } from "../scripts/seedAdmin.js";
import { verifyAuditChain } from "../services/audit.service.js";
import {
  GENESIS_HASH,
  computeAuditEventHash,
  sanitizeAuditMetadata,
} from "../utils/auditHash.js";

const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
);

function matchesFilter(doc, filter = {}) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === "$or") {
      return condition.some((clause) => matchesFilter(doc, clause));
    }

    const fieldVal = doc[key];
    if (condition instanceof RegExp) {
      return typeof fieldVal === "string" && condition.test(fieldVal);
    }

    if (
      condition &&
      typeof condition === "object" &&
      !Array.isArray(condition)
    ) {
      if (Object.prototype.hasOwnProperty.call(condition, "$ne")) {
        return String(fieldVal) !== String(condition.$ne);
      }
      if (Object.prototype.hasOwnProperty.call(condition, "$in")) {
        return condition.$in.some((item) => String(item) === String(fieldVal));
      }
    }

    if (
      condition &&
      typeof condition === "object" &&
      typeof condition.toString === "function" &&
      !(condition instanceof Date)
    ) {
      return fieldVal?.toString() === condition.toString();
    }

    return fieldVal === condition;
  });
}

function setupInMemoryDb() {
  const users = [];
  const sessions = [];
  const documents = [];
  const shares = [];
  const auditEvents = [];
  let auditHead = null;

  vi.spyOn(User, "findOne").mockImplementation((query) => {
    const matched = users.find((u) => matchesFilter(u, query)) || null;
    return {
      select: async () => matched,
      lean: async () => (matched ? matched.toObject() : null),
      then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
    };
  });

  vi.spyOn(User, "find").mockImplementation((query = {}) => {
    let results = users.filter((u) => matchesFilter(u, query));
    const qb = {
      select() {
        return qb;
      },
      sort(sortSpec) {
        if (sortSpec?.createdAt === -1) {
          results = [...results].sort(
            (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
          );
        }
        return qb;
      },
      skip(n) {
        results = results.slice(n);
        return qb;
      },
      limit(n) {
        results = results.slice(0, n);
        return qb;
      },
      then(resolve, reject) {
        return Promise.resolve(results).then(resolve, reject);
      },
    };
    return qb;
  });

  vi.spyOn(User, "countDocuments").mockImplementation(async (query = {}) => {
    return users.filter((u) => matchesFilter(u, query)).length;
  });

  vi.spyOn(User, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    const user = new User(payload);
    const err = user.validateSync();
    if (err) throw err;
    user.createdAt = new Date();
    user.updatedAt = new Date();
    users.push(user);
    return Array.isArray(data) ? [user] : user;
  });

  vi.spyOn(User, "findById").mockImplementation(async (id) => {
    return users.find((u) => u._id.toString() === String(id)) || null;
  });

  vi.spyOn(User.prototype, "save").mockImplementation(async function () {
    this.updatedAt = new Date();
    return this;
  });

  vi.spyOn(Session, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    const session = new Session(payload);
    const err = session.validateSync();
    if (err) throw err;
    sessions.push(session);
    return Array.isArray(data) ? [session] : session;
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

  vi.spyOn(Session, "updateMany").mockImplementation(async (filter, update) => {
    let modified = 0;
    for (const session of sessions) {
      if (matchesFilter(session, filter)) {
        Object.assign(session, update.$set || {});
        modified += 1;
      }
    }
    return { modifiedCount: modified };
  });

  vi.spyOn(Document, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    const doc = new Document(payload);
    const err = doc.validateSync();
    if (err) throw err;
    doc.createdAt = new Date();
    doc.updatedAt = new Date();
    documents.push(doc);
    return Array.isArray(data) ? [doc] : doc;
  });

  vi.spyOn(Document, "findById").mockImplementation(async (id) => {
    return documents.find((d) => d._id.toString() === String(id)) || null;
  });

  vi.spyOn(Document, "find").mockImplementation((filter = {}) => {
    let results = documents.filter((d) => matchesFilter(d, filter));
    const qb = {
      select() {
        return qb;
      },
      sort(sortSpec) {
        if (sortSpec?.uploadedAt === -1) {
          results = [...results].sort(
            (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)
          );
        }
        return qb;
      },
      then(resolve, reject) {
        return Promise.resolve(results).then(resolve, reject);
      },
    };
    return qb;
  });

  vi.spyOn(Document.prototype, "save").mockImplementation(async function () {
    this.updatedAt = new Date();
    return this;
  });

  vi.spyOn(Share, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    const share = new Share(payload);
    const err = share.validateSync();
    if (err) throw err;
    share.createdAt = new Date();
    share.updatedAt = new Date();
    shares.push(share);
    return Array.isArray(data) ? [share] : share;
  });

  vi.spyOn(Share, "findById").mockImplementation(async (id) => {
    return shares.find((s) => s._id.toString() === String(id)) || null;
  });

  vi.spyOn(Share, "findOne").mockImplementation(async (filter = {}) => {
    return shares.find((s) => matchesFilter(s, filter)) || null;
  });

  vi.spyOn(Share, "find").mockImplementation((filter = {}) => {
    let matchedShares = shares.filter((s) => matchesFilter(s, filter));
    let populateConfig = null;
    const qb = {
      populate(config) {
        populateConfig = config;
        return qb;
      },
      sort(sortSpec) {
        const field = sortSpec?.createdAt ? "createdAt" : "updatedAt";
        matchedShares = [...matchedShares].sort(
          (a, b) => new Date(b[field]) - new Date(a[field])
        );
        return qb;
      },
      then(resolve, reject) {
        const hydrated = matchedShares.map((share) => {
          const clone = {
            ...share.toObject(),
            _id: share._id,
            createdAt: share.createdAt,
            updatedAt: share.updatedAt,
          };
          if (populateConfig?.path === "documentId") {
            const doc = documents.find(
              (d) => d._id.toString() === share.documentId.toString()
            );
            const matchOk =
              !populateConfig.match ||
              (doc && matchesFilter(doc, populateConfig.match));
            clone.documentId = matchOk ? doc : null;
          } else if (populateConfig?.path === "recipientId") {
            const recipient = users.find(
              (u) => u._id.toString() === share.recipientId.toString()
            );
            clone.recipientId = recipient || null;
          }
          return clone;
        });
        return Promise.resolve(hydrated).then(resolve, reject);
      },
    };
    return qb;
  });

  vi.spyOn(Share.prototype, "save").mockImplementation(async function () {
    this.updatedAt = new Date();
    return this;
  });

  vi.spyOn(AuditHead, "findById").mockImplementation(async (id) => {
    return auditHead && auditHead._id === id ? auditHead : null;
  });

  vi.spyOn(AuditHead, "create").mockImplementation(async (data) => {
    const payload = Array.isArray(data) ? data[0] : data;
    auditHead = new AuditHead(payload);
    return Array.isArray(data) ? [auditHead] : auditHead;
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

  vi.spyOn(AuditEvent, "find").mockImplementation((filter = {}) => {
    let results = auditEvents.filter((e) => matchesFilter(e, filter));
    const qb = {
      sort(sortSpec) {
        if (sortSpec?.sequence === 1) {
          results = [...results].sort((a, b) => a.sequence - b.sequence);
        } else if (sortSpec?.sequence === -1) {
          results = [...results].sort((a, b) => b.sequence - a.sequence);
        }
        return qb;
      },
      skip(n) {
        results = results.slice(n);
        return qb;
      },
      limit(n) {
        results = results.slice(0, n);
        return qb;
      },
      then(resolve, reject) {
        return Promise.resolve(results).then(resolve, reject);
      },
    };
    return qb;
  });

  vi.spyOn(AuditEvent, "countDocuments").mockImplementation(
    async (filter = {}) => {
      return auditEvents.filter((e) => matchesFilter(e, filter)).length;
    }
  );

  return {
    users,
    sessions,
    documents,
    shares,
    auditEvents,
    getAuditHead: () => auditHead,
    setAuditHead: (nextHead) => {
      auditHead = nextHead;
    },
  };
}

function setupMockGridFsBucket() {
  const files = new Map();

  const openUploadStream = vi.fn((filename, options = {}) => {
    const chunks = [];
    const id = new mongoose.Types.ObjectId();
    return new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        callback();
      },
      final(callback) {
        const data = Buffer.concat(chunks);
        files.set(filename, {
          _id: id,
          filename,
          length: data.length,
          metadata: options.metadata || {},
          data,
        });
        callback();
      },
    });
  });

  const find = vi.fn((query = {}) => {
    const matched = [...files.values()].filter(
      (f) => !query.filename || f.filename === query.filename
    );
    return {
      limit(n) {
        return { toArray: async () => matched.slice(0, n) };
      },
      toArray: async () => matched,
    };
  });

  const openDownloadStream = vi.fn((id) => {
    const entry = [...files.values()].find(
      (f) => f._id.toString() === String(id)
    );
    if (!entry) throw new Error("FileNotFound");
    return Readable.from(entry.data);
  });

  const deleteFn = vi.fn(async (id) => {
    for (const [key, entry] of files.entries()) {
      if (entry._id.toString() === String(id)) files.delete(key);
    }
  });

  return {
    files,
    bucket: { openUploadStream, find, openDownloadStream, delete: deleteFn },
  };
}

async function createVerifiedUser(
  app,
  store,
  { fullName, username, email, role = "user" }
) {
  const password = "Password123!";
  await request(app).post("/api/auth/register").send({
    fullName,
    username,
    email,
    password,
  });

  const dbUser = store.users.find((u) => u.email === email.toLowerCase());
  dbUser.emailVerified = true;
  dbUser.accountRole = role;

  const loginRes = await request(app).post("/api/auth/login").send({
    email,
    password,
  });

  return {
    dbUser,
    user: loginRes.body.data.user,
    cookie: loginRes.headers["set-cookie"][0],
  };
}

describe("Tamper-Evident Audit Trail, Admin Controls, and Chain Verification (G5)", () => {
  let store;
  let mockGridFs;

  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.JWT_ACCESS_SECRET = "test-only-jwt-secret-at-least-32-characters";
    process.env.BCRYPT_SALT_ROUNDS = "4";
    process.env.CLIENT_URL = "http://localhost:5173";

    store = setupInMemoryDb();
    mockGridFs = setupMockGridFsBucket();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes deterministic canonical SHA-256 hashes and redacts sensitive metadata keys", () => {
    const ts = new Date("2026-12-07T12:00:00.000Z");
    const eventA = {
      sequence: 1,
      eventId: "evt-1",
      actorId: "507f1f77bcf86cd799439011",
      actorType: "user",
      action: "DOCUMENT_SHARE",
      documentId: "507f1f77bcf86cd799439012",
      targetUserId: "507f1f77bcf86cd799439013",
      outcome: "success",
      reason: null,
      timestamp: ts,
      metadata: { b: 2, a: 1, nested: { z: true, y: false } },
    };
    const eventB = {
      ...eventA,
      timestamp: "2026-12-07T12:00:00.000Z",
      metadata: { nested: { y: false, z: true }, a: 1, b: 2 },
    };

    expect(computeAuditEventHash(GENESIS_HASH, eventA)).toBe(
      computeAuditEventHash(GENESIS_HASH, eventB)
    );

    const scrubbed = sanitizeAuditMetadata({
      password: "secret",
      jwtToken: "abc",
      cookie: "sid=1",
      safeField: "ok",
    });
    expect(scrubbed).toEqual({
      password: "[REDACTED]",
      jwtToken: "[REDACTED]",
      cookie: "[REDACTED]",
      safeField: "ok",
    });
  });

  it("records exactly one linked audit event for every security-relevant action and verifies chain integrity", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createVerifiedUser(app, store, {
      fullName: "Owner Audit",
      username: "owneraudit",
      email: "owneraudit@trustvault.test",
    });
    const recipient = await createVerifiedUser(app, store, {
      fullName: "Recipient Audit",
      username: "recipientaudit",
      email: "recipientaudit@trustvault.test",
    });
    const admin = await createVerifiedUser(app, store, {
      fullName: "Admin Audit",
      username: "adminaudit",
      email: "adminaudit@trustvault.test",
      role: "admin",
    });

    // Failed login attempt
    await request(app)
      .post("/api/auth/login")
      .send({ email: owner.user.email, password: "WrongPassword1!" });

    // Upload document
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "audited.pdf");
    const docId = uploadRes.body.data.document.id;

    // Share -> permission change -> preview -> download -> revoke
    const shareRes = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ email: recipient.user.email, permission: "view" });
    const shareId = shareRes.body.data.share.id;

    await request(app)
      .patch(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [owner.cookie])
      .send({ permission: "download" });

    await request(app)
      .get(`/api/documents/${docId}/preview`)
      .set("Cookie", [recipient.cookie]);

    await request(app)
      .get(`/api/documents/${docId}/download`)
      .set("Cookie", [recipient.cookie]);

    await request(app)
      .delete(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [owner.cookie]);

    // Denied unauthorized access attempt (post-revocation download)
    const deniedRes = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set("Cookie", [recipient.cookie]);
    expect(deniedRes.status).toBe(403);

    // Soft-delete document + logout
    await request(app)
      .delete(`/api/documents/${docId}`)
      .set("Cookie", [owner.cookie]);

    await request(app).post("/api/auth/logout").set("Cookie", [owner.cookie]);

    const actions = store.auditEvents.map((e) => e.action);
    expect(actions).toContain("USER_REGISTER");
    expect(actions).toContain("AUTH_LOGIN");
    expect(actions).toContain("AUTH_LOGIN_FAILED");
    expect(actions).toContain("DOCUMENT_UPLOAD");
    expect(actions).toContain("DOCUMENT_SHARE");
    expect(actions).toContain("SHARE_PERMISSION_CHANGE");
    expect(actions).toContain("DOCUMENT_PREVIEW");
    expect(actions).toContain("DOCUMENT_DOWNLOAD");
    expect(actions).toContain("SHARE_REVOKE");
    expect(actions).toContain("ACCESS_DENIED");
    expect(actions).toContain("DOCUMENT_DELETE");
    expect(actions).toContain("AUTH_LOGOUT");

    // Sequence numbers strictly increment by 1 and hashes link seamlessly
    for (let i = 0; i < store.auditEvents.length; i += 1) {
      const evt = store.auditEvents[i];
      expect(evt.sequence).toBe(i + 1);
      if (i === 0) {
        expect(evt.previousHash).toBe(GENESIS_HASH);
      } else {
        expect(evt.previousHash).toBe(store.auditEvents[i - 1].currentHash);
      }
    }

    const verifyRes = await request(app)
      .get("/api/admin/audit/verify")
      .set("Cookie", [admin.cookie]);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data).toEqual({
      valid: true,
      totalEvents: store.auditEvents.length,
      brokenAtSequence: null,
    });
  });

  it("enforces owner-only /api/audit routes with pagination/filters and exposes zero audit mutation routes", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createVerifiedUser(app, store, {
      fullName: "Doc Owner",
      username: "docowner",
      email: "docowner@trustvault.test",
    });
    const recipient = await createVerifiedUser(app, store, {
      fullName: "Doc Recipient",
      username: "docrecipient",
      email: "docrecipient@trustvault.test",
    });
    const admin = await createVerifiedUser(app, store, {
      fullName: "Doc Audit Admin",
      username: "docauditadmin",
      email: "docauditadmin@trustvault.test",
      role: "admin",
    });

    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "owner-audit.pdf");
    const docId = uploadRes.body.data.document.id;

    await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ email: recipient.user.email, permission: "view" });

    // Owner sees paginated, filtered audit events for owned documents
    const myAuditRes = await request(app)
      .get(`/api/audit/my-documents?action=DOCUMENT_SHARE&page=1&limit=5`)
      .set("Cookie", [owner.cookie]);
    expect(myAuditRes.status).toBe(200);
    expect(myAuditRes.body.data.events).toHaveLength(1);
    expect(myAuditRes.body.data.events[0].action).toBe("DOCUMENT_SHARE");
    expect(myAuditRes.body.data.pagination.total).toBe(1);

    const docAuditRes = await request(app)
      .get(`/api/audit/documents/${docId}`)
      .set("Cookie", [owner.cookie]);
    expect(docAuditRes.status).toBe(200);
    expect(docAuditRes.body.data.events.length).toBeGreaterThanOrEqual(2);

    // Recipient (non-owner) cannot view owner's document audit history and attempt is audited
    const recipientAuditAttempt = await request(app)
      .get(`/api/audit/documents/${docId}`)
      .set("Cookie", [recipient.cookie]);
    expect(recipientAuditAttempt.status).toBe(403);
    expect(
      store.auditEvents.some(
        (e) =>
          e.action === "ACCESS_DENIED" &&
          e.actorId?.toString() === recipient.user.id &&
          e.documentId?.toString() === docId
      )
    ).toBe(true);

    // Zero PUT, PATCH, or DELETE audit endpoints exist
    const evtId = store.auditEvents[0].eventId;
    expect(
      (
        await request(app)
          .put(`/api/audit/documents/${docId}`)
          .set("Cookie", [owner.cookie])
          .send({})
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/audit/my-documents`)
          .set("Cookie", [owner.cookie])
          .send({})
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/admin/audit/${evtId}`)
          .set("Cookie", [admin.cookie])
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/admin/audit/${evtId}`)
          .set("Cookie", [admin.cookie])
          .send({ outcome: "success" })
      ).status
    ).toBe(404);
  });

  it("enforces admin controls: blocks non-admins, denies admin content preview/download, revokes sessions on disable, and requires reason", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createVerifiedUser(app, store, {
      fullName: "Normal Owner",
      username: "normalowner",
      email: "normalowner@trustvault.test",
    });
    const recipient = await createVerifiedUser(app, store, {
      fullName: "Normal Recipient",
      username: "normalrecipient",
      email: "normalrecipient@trustvault.test",
    });
    const admin = await createVerifiedUser(app, store, {
      fullName: "System Admin",
      username: "sysadmin",
      email: "sysadmin@trustvault.test",
      role: "admin",
    });

    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "confidential.pdf");
    const docId = uploadRes.body.data.document.id;

    // Non-admin blocked from /api/admin/* and audited
    const nonAdminAudit = await request(app)
      .get("/api/admin/audit")
      .set("Cookie", [owner.cookie]);
    expect(nonAdminAudit.status).toBe(403);
    expect(nonAdminAudit.body.code).toBe("ADMIN_REQUIRED");

    // Admin has NO automatic access to document content (/preview or /download)
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [admin.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [admin.cookie])
      ).status
    ).toBe(403);

    // Admin cannot act without a non-empty reason
    const missingReasonShare = await request(app)
      .post(`/api/admin/documents/${docId}/share`)
      .set("Cookie", [admin.cookie])
      .send({ email: recipient.user.email, permission: "view", reason: "   " });
    expect(missingReasonShare.status).toBe(400);
    expect(missingReasonShare.body.code).toBe("REASON_REQUIRED");

    const missingReasonDelete = await request(app)
      .post(`/api/admin/documents/${docId}/delete`)
      .set("Cookie", [admin.cookie])
      .send({});
    expect(missingReasonDelete.status).toBe(400);
    expect(missingReasonDelete.body.code).toBe("REASON_REQUIRED");

    // Exceptional admin share, revoke, and delete with valid reasons succeed and are audited
    const adminShare = await request(app)
      .post(`/api/admin/documents/${docId}/share`)
      .set("Cookie", [admin.cookie])
      .send({
        email: recipient.user.email,
        permission: "view",
        reason: "Legal discovery hold access",
      });
    expect(adminShare.status).toBe(201);
    const shareId = adminShare.body.data.share.id;

    const adminRevoke = await request(app)
      .post(`/api/admin/documents/${docId}/revoke`)
      .set("Cookie", [admin.cookie])
      .send({
        shareId,
        reason: "Discovery review window closed",
      });
    expect(adminRevoke.status).toBe(200);
    expect(adminRevoke.body.data.share.status).toBe("revoked");

    const adminDelete = await request(app)
      .post(`/api/admin/documents/${docId}/delete`)
      .set("Cookie", [admin.cookie])
      .send({ reason: "Policy compliance removal" });
    expect(adminDelete.status).toBe(200);
    expect(adminDelete.body.data.document.status).toBe("deleted");

    // Disabling user immediately revokes active sessions
    const disableRes = await request(app)
      .patch(`/api/admin/users/${recipient.user.id}/status`)
      .set("Cookie", [admin.cookie])
      .send({ status: "disabled", reason: "Account suspended" });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.user.accountStatus).toBe("disabled");

    const recipientSessions = store.sessions.filter(
      (s) => s.userId.toString() === recipient.user.id
    );
    expect(recipientSessions.every((s) => s.status === "revoked")).toBe(true);

    const meAfterDisable = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [recipient.cookie]);
    expect(meAfterDisable.status).toBe(401);

    // Admin global audit view includes admin actions and reasons
    const globalAuditRes = await request(app)
      .get("/api/admin/audit?limit=50")
      .set("Cookie", [admin.cookie]);
    expect(globalAuditRes.status).toBe(200);
    const adminActions = globalAuditRes.body.data.events.map((e) => e.action);
    expect(adminActions).toContain("ADMIN_DOCUMENT_SHARE");
    expect(adminActions).toContain("ADMIN_DOCUMENT_REVOKE");
    expect(adminActions).toContain("ADMIN_DOCUMENT_DELETE");
    expect(adminActions).toContain("ADMIN_USER_STATUS_CHANGE");

    const usersList = await request(app)
      .get("/api/admin/users")
      .set("Cookie", [admin.cookie]);
    expect(usersList.status).toBe(200);
    expect(usersList.body.data.users.length).toBeGreaterThanOrEqual(3);
  });

  it("verifyAuditChain() detects altered fields, reordered events, and deleted records", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createVerifiedUser(app, store, {
      fullName: "Tamper Tester",
      username: "tampertester",
      email: "tamper@trustvault.test",
    });

    await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "chain-1.pdf");

    await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "chain-2.pdf");

    expect(store.auditEvents.length).toBeGreaterThanOrEqual(4);
    expect((await verifyAuditChain()).valid).toBe(true);

    // 1. Altering an event field directly in DB breaks hash verification at that exact sequence
    const targetEvent = store.auditEvents[1];
    const originalAction = targetEvent._doc.action;
    targetEvent._doc.action = "TAMPERED_ACTION";
    const alteredResult = await verifyAuditChain();
    expect(alteredResult.valid).toBe(false);
    expect(alteredResult.brokenAtSequence).toBe(targetEvent.sequence);
    targetEvent._doc.action = originalAction;
    expect((await verifyAuditChain()).valid).toBe(true);

    // 2. Reordering events (swapping sequence numbers in DB) breaks linkage verification
    store.auditEvents[1]._doc.sequence = 3;
    store.auditEvents[2]._doc.sequence = 2;
    const reorderedResult = await verifyAuditChain();
    expect(reorderedResult.valid).toBe(false);
    expect(reorderedResult.brokenAtSequence).toBe(2);

    // Restore original sequence numbers
    store.auditEvents[1]._doc.sequence = 2;
    store.auditEvents[2]._doc.sequence = 3;
    expect((await verifyAuditChain()).valid).toBe(true);

    // 3. Deleting a middle record creates a sequence/linkage break
    const removedMiddle = store.auditEvents.splice(1, 1)[0];
    const deletedMiddleResult = await verifyAuditChain();
    expect(deletedMiddleResult.valid).toBe(false);
    expect(deletedMiddleResult.brokenAtSequence).toBe(2);

    // Restore middle record, then delete the last record (AuditHead mismatch)
    store.auditEvents.splice(1, 0, removedMiddle);
    expect((await verifyAuditChain()).valid).toBe(true);
    store.auditEvents.pop();
    const deletedTailResult = await verifyAuditChain();
    expect(deletedTailResult.valid).toBe(false);
    expect(deletedTailResult.brokenAtSequence).toBe(store.auditEvents.length);
  });

  it("seedAdminFromEnv creates or promotes an admin account safely and fails closed on missing vars", async () => {
    await expect(seedAdminFromEnv({})).rejects.toThrow(/ADMIN_EMAIL/);

    const created = await seedAdminFromEnv({
      ADMIN_EMAIL: "RootAdmin@TrustVault.test",
      ADMIN_USERNAME: "RootAdmin",
      ADMIN_PASSWORD: "AdminPassword123!",
    });
    expect(created.action).toBe("ADMIN_ACCOUNT_CREATED");
    expect(created.accountRole).toBe("admin");
    expect(created.email).toBe("rootadmin@trustvault.test");
    expect(store.users[0].emailVerified).toBe(true);
    expect(store.users[0].passwordHash.startsWith("$2")).toBe(true);

    const promoted = await seedAdminFromEnv({
      ADMIN_EMAIL: "rootadmin@trustvault.test",
      ADMIN_USERNAME: "rootadmin",
      ADMIN_PASSWORD: "NewAdminPassword123!",
    });
    expect(promoted.action).toBe("ADMIN_ACCOUNT_PROMOTED");
    expect(store.users).toHaveLength(1);
    expect((await verifyAuditChain()).valid).toBe(true);
  });

  it("fails closed on upload if audit persistence fails and triggers compensating GridFS deletion", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createVerifiedUser(app, store, {
      fullName: "Fail Closed Owner",
      username: "failclosedowner",
      email: "failclosed@trustvault.test",
    });

    vi.spyOn(AuditEvent, "create").mockRejectedValueOnce(
      new Error("Audit DB write failure")
    );

    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "audit-rollback.pdf");

    expect(res.status).toBe(500);
    expect(res.body.stack).toBeUndefined();
    expect(mockGridFs.bucket.delete).toHaveBeenCalledTimes(1);
    expect(mockGridFs.files.size).toBe(0);
  });
});
