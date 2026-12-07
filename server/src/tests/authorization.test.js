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

const PDF_BYTES = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
);

function makeZipBuffer(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const [name, content] of entries) {
    const nameBuf = Buffer.from(name);
    const dataBuf = Buffer.from(content);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);
    locals.push(localHeader, dataBuf);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);
    centrals.push(centralHeader);

    offset += localHeader.length + dataBuf.length;
  }

  const centralSize = centrals.reduce((sum, buf) => sum + buf.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, ...centrals, endRecord]);
}

const DOCX_BYTES = makeZipBuffer([
  [
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  ],
  ["word/document.xml", "<w:document/>"],
]);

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
      !Array.isArray(condition) &&
      Object.prototype.hasOwnProperty.call(condition, "$ne")
    ) {
      return String(fieldVal) !== String(condition.$ne);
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
    const matched = users.find((u) => matchesFilter(u, query)) || null;
    return {
      select: async () => matched,
      lean: async () => (matched ? matched.toObject() : null),
      then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
    };
  });

  vi.spyOn(User, "find").mockImplementation((query) => {
    let results = users.filter((u) => matchesFilter(u, query));
    const qb = {
      select() {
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

  vi.spyOn(User, "create").mockImplementation(async (data) => {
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

  vi.spyOn(Document, "create").mockImplementation(async (data) => {
    const doc = new Document(data);
    const err = doc.validateSync();
    if (err) throw err;
    doc.createdAt = new Date();
    doc.updatedAt = new Date();
    documents.push(doc);
    return doc;
  });

  vi.spyOn(Document, "findById").mockImplementation(async (id) => {
    return documents.find((d) => d._id.toString() === String(id)) || null;
  });

  vi.spyOn(Document, "find").mockImplementation((filter) => {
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
    const duplicate = shares.find(
      (s) =>
        s.status === "active" &&
        s.documentId.toString() === data.documentId.toString() &&
        s.recipientId.toString() === data.recipientId.toString()
    );
    if (duplicate) {
      const dupErr = new Error("Duplicate active share");
      dupErr.code = 11000;
      throw dupErr;
    }
    const share = new Share(data);
    const err = share.validateSync();
    if (err) throw err;
    share.createdAt = new Date();
    share.updatedAt = new Date();
    shares.push(share);
    return share;
  });

  vi.spyOn(Share, "findById").mockImplementation(async (id) => {
    return shares.find((s) => s._id.toString() === String(id)) || null;
  });

  vi.spyOn(Share, "findOne").mockImplementation(async (filter) => {
    return shares.find((s) => matchesFilter(s, filter)) || null;
  });

  vi.spyOn(Share, "find").mockImplementation((filter) => {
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

  return { users, sessions, documents, shares };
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

async function createUserSession(
  app,
  store,
  { fullName, username, email, emailVerified = true, accountStatus = "active" }
) {
  const password = "Password123!";
  await request(app).post("/api/auth/register").send({
    fullName,
    username,
    email,
    password,
  });

  const dbUser = store.users.find((u) => u.email === email.toLowerCase());
  dbUser.emailVerified = emailVerified;

  const loginRes = await request(app).post("/api/auth/login").send({
    email,
    password,
  });

  dbUser.accountStatus = accountStatus;

  return {
    dbUser,
    user: loginRes.body.data.user,
    cookie: loginRes.headers["set-cookie"][0],
  };
}

describe("Authorization Engine, Sharing, Streaming, and Revocation (G1–G4)", () => {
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

  it("enforces verified-only user search returning minimal fields while excluding self and disabled/unverified users", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const alice = await createUserSession(app, store, {
      fullName: "Alice Owner",
      username: "alice_search",
      email: "alice.search@trustvault.test",
      emailVerified: true,
    });
    await createUserSession(app, store, {
      fullName: "Bob Verified",
      username: "bob_verified",
      email: "bob.search@trustvault.test",
      emailVerified: true,
    });
    await createUserSession(app, store, {
      fullName: "Carol Unverified",
      username: "carol_search",
      email: "carol.search@trustvault.test",
      emailVerified: false,
    });
    const carol = store.users.find((u) => u.username === "carol_search");
    await createUserSession(app, store, {
      fullName: "Dave Disabled",
      username: "dave_disabled",
      email: "dave.search@trustvault.test",
      emailVerified: true,
      accountStatus: "disabled",
    });

    // Unverified user cannot search
    const carolLoginCookie = (
      await request(app).post("/api/auth/login").send({
        email: carol.email,
        password: "Password123!",
      })
    ).headers["set-cookie"][0];

    const unverifiedSearch = await request(app)
      .get("/api/users/search?q=bob")
      .set("Cookie", [carolLoginCookie]);
    expect(unverifiedSearch.status).toBe(403);
    expect(unverifiedSearch.body.code).toBe("EMAIL_NOT_VERIFIED");

    // Verified search returns only active, verified matches excluding self
    const searchRes = await request(app)
      .get("/api/users/search?q=search")
      .set("Cookie", [alice.cookie]);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.users).toHaveLength(1);
    expect(searchRes.body.data.users[0]).toEqual({
      _id: expect.any(String),
      fullName: "Bob Verified",
      username: "bob_verified",
      email: "bob.search@trustvault.test",
    });
    expect(searchRes.body.data.users[0].passwordHash).toBeUndefined();
    expect(searchRes.body.data.users[0].accountRole).toBeUndefined();

    // Regex metacharacters in search query are safely escaped
    const regexRes = await request(app)
      .get("/api/users/search?q=(.*)+")
      .set("Cookie", [alice.cookie]);
    expect(regexRes.status).toBe(200);
    expect(regexRes.body.data.users).toEqual([]);
  });

  it("G1: blocks unauthenticated, unverified, disabled, and unshared IDOR access across metadata, preview, and download", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createUserSession(app, store, {
      fullName: "Owner One",
      username: "owner1",
      email: "owner1@trustvault.test",
      emailVerified: true,
    });
    const stranger = await createUserSession(app, store, {
      fullName: "Stranger Two",
      username: "stranger2",
      email: "stranger2@trustvault.test",
      emailVerified: true,
    });
    const unverified = await createUserSession(app, store, {
      fullName: "Unverified Three",
      username: "unverified3",
      email: "unverified3@trustvault.test",
      emailVerified: false,
    });

    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "secret.pdf");
    const docId = uploadRes.body.data.document.id;
    mockGridFs.bucket.openDownloadStream.mockClear();

    // Unauthenticated
    expect((await request(app).get(`/api/documents/${docId}`)).status).toBe(401);
    expect((await request(app).get(`/api/documents/${docId}/preview`)).status).toBe(401);
    expect((await request(app).get(`/api/documents/${docId}/download`)).status).toBe(401);

    // Unverified user rejected
    const unverifiedMeta = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", [unverified.cookie]);
    expect(unverifiedMeta.status).toBe(403);
    expect(unverifiedMeta.body.code).toBe("EMAIL_NOT_VERIFIED");

    // Stranger (IDOR attempt) rejected on metadata, preview, download
    const idorMeta = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", [stranger.cookie]);
    expect(idorMeta.status).toBe(403);

    const idorPreview = await request(app)
      .get(`/api/documents/${docId}/preview`)
      .set("Cookie", [stranger.cookie]);
    expect(idorPreview.status).toBe(403);

    const idorDownload = await request(app)
      .get(`/api/documents/${docId}/download`)
      .set("Cookie", [stranger.cookie]);
    expect(idorDownload.status).toBe(403);

    // Nonexistent and invalid ObjectId
    expect(
      (
        await request(app)
          .get("/api/documents/507f1f77bcf86cd799439011")
          .set("Cookie", [owner.cookie])
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .get("/api/documents/not-an-id")
          .set("Cookie", [owner.cookie])
      ).status
    ).toBe(400);

    // Owner metadata succeeds without exposing storageKey
    const ownerMeta = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", [owner.cookie]);
    expect(ownerMeta.status).toBe(200);
    expect(ownerMeta.body.data.document.storageKey).toBeUndefined();
    expect(ownerMeta.body.data.document.accessRole).toBe("owner");

    // Disabled account blocked immediately
    owner.dbUser.accountStatus = "disabled";
    const disabledAttempt = await request(app)
      .get(`/api/documents/${docId}/preview`)
      .set("Cookie", [owner.cookie]);
    expect(disabledAttempt.status).toBe(403);

    // No GridFS download stream was ever opened for unauthorized/disabled callers
    expect(mockGridFs.bucket.openDownloadStream).not.toHaveBeenCalled();
  });

  it("G3: enforces view vs download permissions, streams preview/download securely, and restricts Office preview without GridFS download", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createUserSession(app, store, {
      fullName: "Owner PDF",
      username: "ownerpdf",
      email: "ownerpdf@trustvault.test",
      emailVerified: true,
    });
    const recipient = await createUserSession(app, store, {
      fullName: "Recipient View",
      username: "recipientview",
      email: "recipientview@trustvault.test",
      emailVerified: true,
    });

    const pdfUpload = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "board-deck.pdf");
    const pdfId = pdfUpload.body.data.document.id;

    const docxUpload = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", DOCX_BYTES, {
        filename: "memo.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    const docxId = docxUpload.body.data.document.id;

    const txtUpload = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", Buffer.from("Read-only UTF-8 preview: αβγ"), {
        filename: "notes αβγ.txt",
        contentType: "text/plain; charset=utf-8",
      });
    const txtId = txtUpload.body.data.document.id;

    // Share PDF as view-only
    const sharePdfRes = await request(app)
      .post(`/api/documents/${pdfId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ email: recipient.user.email, permission: "view" });
    expect(sharePdfRes.status).toBe(201);
    const pdfShareId = sharePdfRes.body.data.share.id;

    // Share DOCX and TXT as view-only
    const shareDocxRes = await request(app)
      .post(`/api/documents/${docxId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ recipientId: recipient.user.id, permission: "view" });
    expect(shareDocxRes.status).toBe(201);

    const shareTxtRes = await request(app)
      .post(`/api/documents/${txtId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ recipientId: recipient.user.id, permission: "view" });
    expect(shareTxtRes.status).toBe(201);

    mockGridFs.bucket.openDownloadStream.mockClear();

    // View-only recipient CAN preview supported PDF and UTF-8 TXT (streamed inline from GridFS)
    const previewPdf = await request(app)
      .get(`/api/documents/${pdfId}/preview`)
      .set("Cookie", [recipient.cookie]);
    expect(previewPdf.status).toBe(200);
    expect(previewPdf.headers["content-type"]).toContain("application/pdf");
    expect(previewPdf.headers["content-disposition"]).toContain("inline");
    expect(previewPdf.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(previewPdf.body).equals(PDF_BYTES)).toBe(true);
    expect(mockGridFs.bucket.openDownloadStream).toHaveBeenCalledTimes(1);

    const previewTxt = await request(app)
      .get(`/api/documents/${txtId}/preview`)
      .set("Cookie", [recipient.cookie]);
    expect(previewTxt.status).toBe(200);
    expect(previewTxt.headers["content-type"]).toContain("text/plain; charset=utf-8");
    expect(previewTxt.headers["content-disposition"]).toContain("inline");
    expect(previewTxt.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(previewTxt.headers["x-content-type-options"]).toBe("nosniff");
    expect(previewTxt.text).toBe("Read-only UTF-8 preview: αβγ");
    expect(mockGridFs.bucket.openDownloadStream).toHaveBeenCalledTimes(2);

    // View-only recipient CANNOT download original PDF (G3)
    const blockedDownload = await request(app)
      .get(`/api/documents/${pdfId}/download`)
      .set("Cookie", [recipient.cookie]);
    expect(blockedDownload.status).toBe(403);
    expect(mockGridFs.bucket.openDownloadStream).toHaveBeenCalledTimes(2);

    // Unsupported Office preview returns clear restricted-preview response WITHOUT touching GridFS
    const docxPreview = await request(app)
      .get(`/api/documents/${docxId}/preview`)
      .set("Cookie", [recipient.cookie]);
    expect(docxPreview.status).toBe(200);
    expect(docxPreview.body.data.previewSupported).toBe(false);
    expect(docxPreview.body.data.restricted).toBe(true);
    expect(docxPreview.headers["x-content-type-options"]).toBe("nosniff");
    expect(mockGridFs.bucket.openDownloadStream).toHaveBeenCalledTimes(2);

    // Owner upgrades PDF share to download
    const upgradeRes = await request(app)
      .patch(`/api/documents/${pdfId}/shares/${pdfShareId}`)
      .set("Cookie", [owner.cookie])
      .send({ permission: "download" });
    expect(upgradeRes.status).toBe(200);
    expect(upgradeRes.body.data.share.permission).toBe("download");

    // Upgraded recipient CAN download original PDF with attachment disposition
    const downloadPdf = await request(app)
      .get(`/api/documents/${pdfId}/download`)
      .set("Cookie", [recipient.cookie]);
    expect(downloadPdf.status).toBe(200);
    expect(downloadPdf.headers["content-disposition"]).toContain("attachment");
    expect(downloadPdf.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(downloadPdf.body).equals(PDF_BYTES)).toBe(true);

    // Downgrade back to view -> download immediately blocked again
    await request(app)
      .patch(`/api/documents/${pdfId}/shares/${pdfShareId}`)
      .set("Cookie", [owner.cookie])
      .send({ permission: "view" });
    const downgradedDownload = await request(app)
      .get(`/api/documents/${pdfId}/download`)
      .set("Cookie", [recipient.cookie]);
    expect(downgradedDownload.status).toBe(403);
  });

  it("G2: immediately revokes access on share DELETE and blocks all access after document soft DELETE", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const owner = await createUserSession(app, store, {
      fullName: "Owner Revoke",
      username: "ownerrevoke",
      email: "ownerrevoke@trustvault.test",
      emailVerified: true,
    });
    const recipient = await createUserSession(app, store, {
      fullName: "Recipient Revoke",
      username: "recipientrevoke",
      email: "recipientrevoke@trustvault.test",
      emailVerified: true,
    });

    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", PDF_BYTES, "revocable.pdf");
    const docId = uploadRes.body.data.document.id;

    const shareRes = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ username: recipient.user.username, permission: "download" });
    const shareId = shareRes.body.data.share.id;

    // Recipient accesses successfully before revocation
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [recipient.cookie])
      ).status
    ).toBe(200);

    // Owner revokes share
    const revokeRes = await request(app)
      .delete(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [owner.cookie]);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.share.status).toBe("revoked");
    expect(revokeRes.body.data.share.revokedAt).toBeTruthy();

    mockGridFs.bucket.openDownloadStream.mockClear();

    // Immediately denied on next request with same active cookie
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}`)
          .set("Cookie", [recipient.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [recipient.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [recipient.cookie])
      ).status
    ).toBe(403);
    expect(mockGridFs.bucket.openDownloadStream).not.toHaveBeenCalled();

    // Re-share works after revocation, then soft-delete immediately blocks everyone
    const updateRevokedRes = await request(app)
      .patch(`/api/documents/${docId}/shares/${shareId}`)
      .set("Cookie", [owner.cookie])
      .send({ permission: "view" });
    expect(updateRevokedRes.status).toBe(400);
    expect(updateRevokedRes.body.code).toBe("SHARE_REVOKED");

    const reshareRes = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set("Cookie", [owner.cookie])
      .send({ username: recipient.user.username, permission: "download" });
    expect(reshareRes.status).toBe(201);

    const deleteDocRes = await request(app)
      .delete(`/api/documents/${docId}`)
      .set("Cookie", [owner.cookie]);
    expect(deleteDocRes.status).toBe(200);
    expect(deleteDocRes.body.data.document.status).toBe("deleted");
    expect(deleteDocRes.body.data.document.deletedAt).toBeTruthy();

    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/preview`)
          .set("Cookie", [recipient.cookie])
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docId}/download`)
          .set("Cookie", [owner.cookie])
      ).status
    ).toBe(404);
    expect(mockGridFs.bucket.openDownloadStream).not.toHaveBeenCalled();
  });

  it("G4: blocks non-owners from sharing, listing shares, updating permissions, revoking, or deleting, and enforces share-to-document binding", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const ownerA = await createUserSession(app, store, {
      fullName: "Owner A",
      username: "ownera",
      email: "ownera@trustvault.test",
      emailVerified: true,
    });
    const recipientB = await createUserSession(app, store, {
      fullName: "Recipient B",
      username: "recipientb",
      email: "recipientb@trustvault.test",
      emailVerified: true,
    });
    const userC = await createUserSession(app, store, {
      fullName: "Third User C",
      username: "userc",
      email: "userc@trustvault.test",
      emailVerified: true,
    });
    const unverifiedUser = await createUserSession(app, store, {
      fullName: "Unverified Four",
      username: "unverified4",
      email: "unverified4@trustvault.test",
      emailVerified: false,
    });
    const disabledUser = await createUserSession(app, store, {
      fullName: "Disabled Five",
      username: "disabled5",
      email: "disabled5@trustvault.test",
      emailVerified: true,
      accountStatus: "disabled",
    });

    const docARes = await request(app)
      .post("/api/documents")
      .set("Cookie", [ownerA.cookie])
      .attach("file", PDF_BYTES, "doc-a.pdf");
    const docAId = docARes.body.data.document.id;

    const docBRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [ownerA.cookie])
      .attach("file", PDF_BYTES, "doc-b.pdf");
    const docBId = docBRes.body.data.document.id;

    // Self-share and unverified/disabled recipient share rejected
    const selfShare = await request(app)
      .post(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: ownerA.user.email, permission: "view" });
    expect(selfShare.status).toBe(400);

    const unverifiedShare = await request(app)
      .post(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: unverifiedUser.user.email, permission: "view" });
    expect(unverifiedShare.status).toBe(400);
    expect(unverifiedShare.body.code).toBe("INVALID_RECIPIENT");

    const disabledShare = await request(app)
      .post(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: disabledUser.user.email, permission: "view" });
    expect(disabledShare.status).toBe(400);
    expect(disabledShare.body.code).toBe("INVALID_RECIPIENT");

    // Valid share on docA for recipientB (download) and on docB for userC (view)
    const shareARes = await request(app)
      .post(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: recipientB.user.email, permission: "download" });
    expect(shareARes.status).toBe(201);
    const shareAId = shareARes.body.data.share.id;

    // Duplicate active share rejected
    const dupShare = await request(app)
      .post(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: recipientB.user.email, permission: "view" });
    expect(dupShare.status).toBe(409);

    const shareBRes = await request(app)
      .post(`/api/documents/${docBId}/shares`)
      .set("Cookie", [ownerA.cookie])
      .send({ email: userC.user.email, permission: "view" });
    const shareBId = shareBRes.body.data.share.id;

    // Even a download-permitted recipient (recipientB) cannot perform owner controls on docA
    expect(
      (
        await request(app)
          .post(`/api/documents/${docAId}/shares`)
          .set("Cookie", [recipientB.cookie])
          .send({ email: userC.user.email, permission: "view" })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/documents/${docAId}/shares`)
          .set("Cookie", [recipientB.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/documents/${docAId}/shares/${shareAId}`)
          .set("Cookie", [recipientB.cookie])
          .send({ permission: "view" })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/documents/${docAId}/shares/${shareAId}`)
          .set("Cookie", [recipientB.cookie])
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/documents/${docAId}`)
          .set("Cookie", [recipientB.cookie])
      ).status
    ).toBe(403);

    // Unrelated userC also blocked from deleting or managing docA
    expect(
      (
        await request(app)
          .delete(`/api/documents/${docAId}`)
          .set("Cookie", [userC.cookie])
      ).status
    ).toBe(403);

    // Document A must still be active
    expect(store.documents.find((d) => d._id.toString() === docAId).status).toBe(
      "active"
    );

    // Cross-document shareId manipulation rejected (even by owner of both docs)
    const crossPatch = await request(app)
      .patch(`/api/documents/${docAId}/shares/${shareBId}`)
      .set("Cookie", [ownerA.cookie])
      .send({ permission: "download" });
    expect(crossPatch.status).toBe(404);

    const crossDelete = await request(app)
      .delete(`/api/documents/${docAId}/shares/${shareBId}`)
      .set("Cookie", [ownerA.cookie]);
    expect(crossDelete.status).toBe(404);

    // shareB remains active & view-only
    const shareBRecord = store.shares.find((s) => s._id.toString() === shareBId);
    expect(shareBRecord.status).toBe("active");
    expect(shareBRecord.permission).toBe("view");

    // Owner listing shares returns active shares cleanly
    const ownerSharesRes = await request(app)
      .get(`/api/documents/${docAId}/shares`)
      .set("Cookie", [ownerA.cookie]);
    expect(ownerSharesRes.status).toBe(200);
    expect(ownerSharesRes.body.data.shares).toHaveLength(1);
    expect(ownerSharesRes.body.data.shares[0].recipient.email).toBe(
      recipientB.user.email
    );
  });
});
