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

const CONFIDENTIAL_PDF = Buffer.from(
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

  return { users, sessions, documents, shares, auditEvents };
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

async function registerVerifyAndLogin(app, store, { fullName, username, email }) {
  const password = "Password123!";
  const regRes = await request(app).post("/api/auth/register").send({
    fullName,
    username,
    email,
    password,
    confirmPassword: password,
  });
  expect(regRes.status).toBe(201);

  const dbUser = store.users.find((u) => u.email === email.toLowerCase());
  dbUser.emailVerified = true;

  const loginRes = await request(app).post("/api/auth/login").send({
    email,
    password,
  });
  expect(loginRes.status).toBe(200);

  return {
    user: loginRes.body.data.user,
    cookie: loginRes.headers["set-cookie"][0],
  };
}

describe("PRD Section 17.9 End-to-End 3-User Security Scenario (Alice, Bob, Charlie + Admin)", () => {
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

  it("executes full 20-step workflow: Alice (owner), Bob (view -> download -> revoked), Charlie (IDOR attacker), and Admin chain verification", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    // 1-3. Alice, Bob, and Charlie register, verify, and log in
    const alice = await registerVerifyAndLogin(app, store, {
      fullName: "Alice Owner",
      username: "alice_e2e",
      email: "alice.e2e@trustvault.test",
    });
    const bob = await registerVerifyAndLogin(app, store, {
      fullName: "Bob Recipient",
      username: "bob_e2e",
      email: "bob.e2e@trustvault.test",
    });
    const charlie = await registerVerifyAndLogin(app, store, {
      fullName: "Charlie Attacker",
      username: "charlie_e2e",
      email: "charlie.e2e@trustvault.test",
    });

    // Provision Admin via seedAdminFromEnv and log in
    await seedAdminFromEnv({
      ADMIN_EMAIL: "admin.e2e@trustvault.test",
      ADMIN_USERNAME: "admin_e2e",
      ADMIN_PASSWORD: "AdminPassword123!",
    });
    const adminLoginRes = await request(app).post("/api/auth/login").send({
      email: "admin.e2e@trustvault.test",
      password: "AdminPassword123!",
    });
    const adminCookie = adminLoginRes.headers["set-cookie"][0];

    // 4. Alice uploads a confidential PDF
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [alice.cookie])
      .attach("file", CONFIDENTIAL_PDF, "board-roadmap.pdf");
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.data.document.id;
    expect(uploadRes.body.data.document.storageKey).toBeUndefined();

    // 5-6. Bob attempts access before sharing -> denied (403)
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}`)
          .set("Cookie", [bob.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [bob.cookie])
      ).status
    ).toBe(403);

    // 7. Alice searches for Bob and shares with view permission
    const searchRes = await request(app)
      .get("/api/users/search?q=bob_e2e")
      .set("Cookie", [alice.cookie]);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.users[0]._id).toBe(bob.user.id);

    const shareRes = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set("Cookie", [alice.cookie])
      .send({ recipientId: bob.user.id, permission: "view" });
    expect(shareRes.status).toBe(201);
    const shareId = shareRes.body.data.share.id;

    // 8. Bob sees shared document with Alice owner details and opens preview
    const bobSharedRes = await request(app)
      .get("/api/documents/shared")
      .set("Cookie", [bob.cookie]);
    expect(bobSharedRes.status).toBe(200);
    expect(bobSharedRes.body.data.documents).toHaveLength(1);
    expect(bobSharedRes.body.data.documents[0].permission).toBe("view");
    expect(bobSharedRes.body.data.documents[0].owner.username).toBe("alice_e2e");

    const bobPreviewRes = await request(app)
      .get(`/api/documents/${docId}/preview`)
      .set("Cookie", [bob.cookie]);
    expect(bobPreviewRes.status).toBe(200);
    expect(bobPreviewRes.headers["content-disposition"]).toContain("inline");
    expect(bobPreviewRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(bobPreviewRes.body).equals(CONFIDENTIAL_PDF)).toBe(true);

    // 9-10. Bob attempts download while view-only -> denied (403)
    const bobDeniedDownload = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set("Cookie", [bob.cookie]);
    expect(bobDeniedDownload.status).toBe(403);

    // 11. Alice upgrades Bob's permission to download
    const upgradeRes = await request(app)
      .patch(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [alice.cookie])
      .send({ permission: "download" });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.share.permission).toBe("download");

    // 12. Bob downloads successfully
    const bobDownloadRes = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set("Cookie", [bob.cookie]);
    expect(bobDownloadRes.status).toBe(200);
    expect(bobDownloadRes.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(bobDownloadRes.body).equals(CONFIDENTIAL_PDF)).toBe(true);

    // 13. Alice revokes Bob's access
    const revokeRes = await request(app)
      .delete(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [alice.cookie]);
    expect(revokeRes.status).toBe(200);

    // 14-15. Bob tries previous document URLs -> immediately denied (403)
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}`)
          .set("Cookie", [bob.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [bob.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [bob.cookie])
      ).status
    ).toBe(403);

    // 16-17. Charlie (unauthorized IDOR attacker) tries document, shares, delete, and audit -> all denied (403)
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}`)
          .set("Cookie", [charlie.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [charlie.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [charlie.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/documents/${docId}/shares`)
          .set("Cookie", [charlie.cookie])
          .send({ recipientId: charlie.user.id, permission: "download" })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/documents/${docId}`)
          .set("Cookie", [charlie.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/audit/documents/${docId}`)
          .set("Cookie", [charlie.cookie])
      ).status
    ).toBe(403);

    // 18. Alice checks her document audit trail
    const aliceAuditRes = await request(app)
      .get(`/api/audit/documents/${docId}?limit=50`)
      .set("Cookie", [alice.cookie]);
    expect(aliceAuditRes.status).toBe(200);
    const docActions = aliceAuditRes.body.data.events.map((e) => e.action);
    expect(docActions).toContain("DOCUMENT_UPLOAD");
    expect(docActions).toContain("DOCUMENT_SHARE");
    expect(docActions).toContain("SHARE_PERMISSION_CHANGE");
    expect(docActions).toContain("DOCUMENT_PREVIEW");
    expect(docActions).toContain("DOCUMENT_DOWNLOAD");
    expect(docActions).toContain("SHARE_REVOKE");
    expect(docActions).toContain("ACCESS_DENIED");

    // 19. Admin checks global security events (and has no content access to Alice's PDF)
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [adminCookie])
      ).status
    ).toBe(403);

    const adminAuditRes = await request(app)
      .get("/api/admin/audit?limit=50")
      .set("Cookie", [adminCookie]);
    expect(adminAuditRes.status).toBe(200);
    expect(adminAuditRes.body.data.events.length).toBeGreaterThanOrEqual(15);

    // 20. Run audit-chain integrity verification
    const verifyRes = await request(app)
      .get("/api/admin/audit/verify")
      .set("Cookie", [adminCookie]);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data).toEqual({
      valid: true,
      totalEvents: store.auditEvents.length,
      brokenAtSequence: null,
    });
  });
});
