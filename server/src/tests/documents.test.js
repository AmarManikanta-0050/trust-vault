import crypto from "node:crypto";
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
import {
  createStorageService,
  getGridFsBucket,
} from "../services/storage.service.js";
import {
  BadRequestError,
  ServiceUnavailableError,
} from "../utils/errors.js";
import { normalizeSafeFilename } from "../utils/fileValidation.js";

const VALID_PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"
);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02,
  0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]);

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

  const matchesSimpleFilter = (item, filter = {}) => {
    return Object.entries(filter).every(([key, value]) => {
      if (key === "$or") {
        return value.some((clause) => matchesSimpleFilter(item, clause));
      }
      if (value && typeof value === "object" && typeof value.toString === "function") {
        return item[key]?.toString() === value.toString();
      }
      return item[key] === value;
    });
  };

  vi.spyOn(User, "findOne").mockImplementation((query) => {
    const matched = users.find((u) => matchesSimpleFilter(u, query)) || null;
    return {
      select: async () => matched,
      lean: async () => (matched ? matched.toObject() : null),
      then: (resolve, reject) => Promise.resolve(matched).then(resolve, reject),
    };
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

  vi.spyOn(Document, "find").mockImplementation((filter) => {
    let results = documents.filter((d) => matchesSimpleFilter(d, filter));
    const queryBuilder = {
      select() {
        return queryBuilder;
      },
      sort(sortSpec) {
        if (sortSpec?.uploadedAt === -1) {
          results = [...results].sort(
            (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)
          );
        }
        return queryBuilder;
      },
      then(resolve, reject) {
        return Promise.resolve(results).then(resolve, reject);
      },
    };
    return queryBuilder;
  });

  vi.spyOn(Share, "find").mockImplementation((filter) => {
    let matchedShares = shares.filter((s) => matchesSimpleFilter(s, filter));
    let populateConfig = null;

    const queryBuilder = {
      populate(config) {
        populateConfig = config;
        return queryBuilder;
      },
      sort(sortSpec) {
        if (sortSpec?.updatedAt === -1) {
          matchedShares = [...matchedShares].sort(
            (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
          );
        }
        return queryBuilder;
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
              (doc && matchesSimpleFilter(doc, populateConfig.match));
            clone.documentId = matchOk ? doc : null;
          }
          return clone;
        });
        return Promise.resolve(hydrated).then(resolve, reject);
      },
    };
    return queryBuilder;
  });

  return { users, sessions, documents, shares };
}

async function registerAndLogin(app, { fullName, username, email }) {
  const password = "Password123!";
  await request(app).post("/api/auth/register").send({
    fullName,
    username,
    email,
    password,
  });

  const loginRes = await request(app).post("/api/auth/login").send({
    email,
    password,
  });

  return {
    user: loginRes.body.data.user,
    cookie: loginRes.headers["set-cookie"][0],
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
    if (!entry) {
      throw new Error("FileNotFound");
    }
    return Readable.from(entry.data);
  });

  const deleteFn = vi.fn(async (id) => {
    for (const [key, entry] of files.entries()) {
      if (entry._id.toString() === String(id)) {
        files.delete(key);
      }
    }
  });

  return {
    files,
    bucket: {
      openUploadStream,
      find,
      openDownloadStream,
      delete: deleteFn,
    },
  };
}

describe("Private Document Upload & Listing (/api/documents)", () => {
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

  it("rejects unauthenticated access to all /api/documents endpoints", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const uploadRes = await request(app)
      .post("/api/documents")
      .attach("file", VALID_PDF_BUFFER, "report.pdf");
    expect(uploadRes.status).toBe(401);

    const ownedRes = await request(app).get("/api/documents/owned");
    expect(ownedRes.status).toBe(401);

    const sharedRes = await request(app).get("/api/documents/shared");
    expect(sharedRes.status).toBe(401);

    expect(mockGridFs.bucket.openUploadStream).not.toHaveBeenCalled();
  });

  it("uploads a valid PDF to private GridFS with UUID storageKey and SHA-256 checksum, excluding storageKey from response", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });
    const owner = await registerAndLogin(app, {
      fullName: "Owner Alice",
      username: "owneralice",
      email: "alice@trustvault.test",
    });

    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PDF_BUFFER, {
        filename: "  Q4 Report.pdf ",
        contentType: "application/pdf",
      });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.success).toBe(true);

    const doc = uploadRes.body.data.document;
    const expectedChecksum = crypto
      .createHash("sha256")
      .update(VALID_PDF_BUFFER)
      .digest("hex");

    expect(doc.ownerId).toBe(owner.user.id);
    expect(doc.originalName).toBe("Q4 Report.pdf");
    expect(doc.extension).toBe("pdf");
    expect(doc.mimeType).toBe("application/pdf");
    expect(doc.fileSize).toBe(VALID_PDF_BUFFER.length);
    expect(doc.checksum).toBe(expectedChecksum);
    expect(doc.status).toBe("active");
    expect(doc.storageKey).toBeUndefined();

    expect(mockGridFs.bucket.openUploadStream).toHaveBeenCalledTimes(1);
    const [storedKey, streamOptions] =
      mockGridFs.bucket.openUploadStream.mock.calls[0];
    expect(streamOptions.metadata.contentType).toBe("application/pdf");
    expect(storedKey).toMatch(
      new RegExp(
        `^docs/${owner.user.id}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.pdf$`
      )
    );
    expect(store.documents[0].storageKey).toBe(storedKey);
    expect(mockGridFs.files.get(storedKey)?.data.equals(VALID_PDF_BUFFER)).toBe(
      true
    );
  });

  it("accepts valid UTF-8 .txt, PNG, and DOCX uploads", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });
    const owner = await registerAndLogin(app, {
      fullName: "Text Uploader",
      username: "textuploader",
      email: "txt@trustvault.test",
    });

    const txtRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", Buffer.from("Safe UTF-8 notes: αβγ\nLine 2\tOK"), {
        filename: "notes.txt",
        contentType: "text/plain; charset=utf-8",
      });
    expect(txtRes.status).toBe(201);
    expect(txtRes.body.data.document.extension).toBe("txt");
    expect(txtRes.body.data.document.mimeType).toBe("text/plain");

    const pngRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PNG_BUFFER, {
        filename: "diagram.png",
        contentType: "image/png",
      });
    expect(pngRes.status).toBe(201);
    expect(pngRes.body.data.document.extension).toBe("png");
    expect(pngRes.body.data.document.mimeType).toBe("image/png");

    const validDocxBuffer = makeZipBuffer([
      [
        "[Content_Types].xml",
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ],
      ["word/document.xml", "<w:document/>"],
    ]);
    const docxRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", validDocxBuffer, {
        filename: "proposal.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    expect(docxRes.status).toBe(201);
    expect(docxRes.body.data.document.extension).toBe("docx");
  });

  it("rejects files larger than 10 MB with 413 without touching GridFS", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });
    const owner = await registerAndLogin(app, {
      fullName: "Large File User",
      username: "largefileuser",
      email: "large@trustvault.test",
    });

    const overLimitBuffer = Buffer.concat([
      Buffer.from("%PDF-1.4\n"),
      Buffer.alloc(10 * 1024 * 1024, 0x41),
    ]);

    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", overLimitBuffer, {
        filename: "oversized.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe("FILE_TOO_LARGE");
    expect(mockGridFs.bucket.openUploadStream).not.toHaveBeenCalled();
    expect(store.documents).toHaveLength(0);
  });

  it("rejects spoofed extensions, mismatched magic bytes, invalid UTF-8 .txt, and empty files", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });
    const owner = await registerAndLogin(app, {
      fullName: "Security Tester",
      username: "securitytester",
      email: "sec@trustvault.test",
    });

    // PE executable spoofed as .pdf
    const exeAsPdf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    const spoofExeRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", exeAsPdf, {
        filename: "invoice.pdf",
        contentType: "application/pdf",
      });
    expect(spoofExeRes.status).toBe(415);
    expect(spoofExeRes.body.code).toBe("UNSUPPORTED_FILE_TYPE");

    // PNG bytes spoofed as .pdf
    const pngAsPdfRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PNG_BUFFER, {
        filename: "spoofed.pdf",
        contentType: "application/pdf",
      });
    expect(pngAsPdfRes.status).toBe(415);

    // Binary/PNG bytes spoofed as .txt
    const binaryAsTxtRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PNG_BUFFER, {
        filename: "binary.txt",
        contentType: "text/plain",
      });
    expect(binaryAsTxtRes.status).toBe(415);

    // Invalid UTF-8 bytes inside .txt
    const badUtf8Res = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", Buffer.from([0xff, 0xfe, 0xfd]), {
        filename: "corrupt.txt",
        contentType: "text/plain",
      });
    expect(badUtf8Res.status).toBe(415);

    // Disallowed extension (.html)
    const htmlRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", Buffer.from("<script>alert(1)</script>"), {
        filename: "xss.html",
        contentType: "text/html",
      });
    expect(htmlRes.status).toBe(415);

    // Plain ZIP spoofed as .docx
    const plainZipBuffer = makeZipBuffer([["payload.exe", "MZ"]]);
    const zipAsDocxRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", plainZipBuffer, {
        filename: "archive.docx",
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    expect(zipAsDocxRes.status).toBe(415);

    // Empty file
    const emptyRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", Buffer.alloc(0), {
        filename: "empty.txt",
        contentType: "text/plain",
      });
    expect(emptyRes.status).toBe(400);

    // Missing file
    const missingRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie]);
    expect(missingRes.status).toBe(400);

    // Dot-only / missing stem filename over HTTP
    const dotOnlyRes = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PDF_BUFFER, {
        filename: ".pdf",
        contentType: "application/pdf",
      });
    expect(dotOnlyRes.status).toBe(400);

    // Direct filename sanitizer checks against path traversal and null bytes
    expect(() => normalizeSafeFilename("../../evil.pdf")).toThrow(BadRequestError);
    expect(() => normalizeSafeFilename("..\\..\\evil.pdf")).toThrow(BadRequestError);
    expect(() => normalizeSafeFilename("evil\0.pdf")).toThrow(BadRequestError);

    expect(mockGridFs.bucket.openUploadStream).not.toHaveBeenCalled();
    expect(store.documents).toHaveLength(0);
  });

  it("performs compensating GridFS object deletion when MongoDB save fails", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });
    const owner = await registerAndLogin(app, {
      fullName: "Rollback Tester",
      username: "rollbacktester",
      email: "rollback@trustvault.test",
    });

    vi.spyOn(Document, "create").mockRejectedValueOnce(
      new Error("Simulated MongoDB write failure")
    );

    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", [owner.cookie])
      .attach("file", VALID_PDF_BUFFER, {
        filename: "contract.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(500);
    expect(res.body.stack).toBeUndefined();
    expect(mockGridFs.bucket.openUploadStream).toHaveBeenCalledTimes(1);
    expect(mockGridFs.bucket.delete).toHaveBeenCalledTimes(1);
    expect(mockGridFs.files.size).toBe(0);
    expect(store.documents).toHaveLength(0);
  });

  it("enforces private default isolation and lists owned vs active shared documents with permissions", async () => {
    const app = createApp({ gridFsBucket: mockGridFs.bucket });

    const alice = await registerAndLogin(app, {
      fullName: "Alice Owner",
      username: "aliceowner",
      email: "aliceowner@trustvault.test",
    });
    const bob = await registerAndLogin(app, {
      fullName: "Bob Recipient",
      username: "bobrecipient",
      email: "bobrecipient@trustvault.test",
    });

    const upload1 = await request(app)
      .post("/api/documents")
      .set("Cookie", [alice.cookie])
      .attach("file", VALID_PDF_BUFFER, "private-alice.pdf");
    expect(upload1.status).toBe(201);

    const upload2 = await request(app)
      .post("/api/documents")
      .set("Cookie", [alice.cookie])
      .attach("file", VALID_PNG_BUFFER, "shared-view.png");
    expect(upload2.status).toBe(201);

    // Private by default: Bob sees neither document in owned or shared.
    const bobOwned = await request(app)
      .get("/api/documents/owned")
      .set("Cookie", [bob.cookie]);
    expect(bobOwned.status).toBe(200);
    expect(bobOwned.body.data.documents).toEqual([]);

    const bobSharedBefore = await request(app)
      .get("/api/documents/shared")
      .set("Cookie", [bob.cookie]);
    expect(bobSharedBefore.status).toBe(200);
    expect(bobSharedBefore.body.data.documents).toEqual([]);

    // Alice sees both active owned documents without storageKey.
    const aliceOwned = await request(app)
      .get("/api/documents/owned")
      .set("Cookie", [alice.cookie]);
    expect(aliceOwned.status).toBe(200);
    expect(aliceOwned.body.data.documents).toHaveLength(2);
    expect(aliceOwned.body.data.documents[0].storageKey).toBeUndefined();
    expect(aliceOwned.body.data.documents[1].storageKey).toBeUndefined();

    // Add an active Share for doc2 (view) and a revoked Share for doc1.
    const activeShare = new Share({
      documentId: upload2.body.data.document.id,
      ownerId: alice.user.id,
      recipientId: bob.user.id,
      permission: "view",
      status: "active",
    });
    activeShare.createdAt = new Date();
    activeShare.updatedAt = new Date();
    store.shares.push(activeShare);

    const revokedShare = new Share({
      documentId: upload1.body.data.document.id,
      ownerId: alice.user.id,
      recipientId: bob.user.id,
      permission: "download",
      status: "revoked",
      revokedAt: new Date(),
    });
    revokedShare.createdAt = new Date();
    revokedShare.updatedAt = new Date();
    store.shares.push(revokedShare);

    const bobSharedAfter = await request(app)
      .get("/api/documents/shared")
      .set("Cookie", [bob.cookie]);
    expect(bobSharedAfter.status).toBe(200);
    expect(bobSharedAfter.body.data.documents).toHaveLength(1);
    expect(bobSharedAfter.body.data.documents[0].id).toBe(
      upload2.body.data.document.id
    );
    expect(bobSharedAfter.body.data.documents[0].permission).toBe("view");
    expect(bobSharedAfter.body.data.documents[0].owner.username).toBe(
      "aliceowner"
    );
    expect(bobSharedAfter.body.data.documents[0].storageKey).toBeUndefined();

    // Soft-deleted documents must never appear in owned or shared lists.
    store.documents[1].status = "deleted";
    const bobSharedAfterDelete = await request(app)
      .get("/api/documents/shared")
      .set("Cookie", [bob.cookie]);
    expect(bobSharedAfterDelete.status).toBe(200);
    expect(bobSharedAfterDelete.body.data.documents).toEqual([]);
  });

  it("storage.service fails closed without MongoDB connection and executes upload/stream/delete via GridFSBucket", async () => {
    expect(() => getGridFsBucket()).toThrow(ServiceUnavailableError);

    const storage = createStorageService({ gridFsBucket: mockGridFs.bucket });
    await storage.uploadPrivateObject({
      key: "docs/test/sample.pdf",
      body: VALID_PDF_BUFFER,
      contentType: "application/pdf",
    });

    const { stream, contentLength, contentType } =
      await storage.getPrivateObjectStream({ key: "docs/test/sample.pdf" });
    expect(contentLength).toBe(VALID_PDF_BUFFER.length);
    expect(contentType).toBe("application/pdf");

    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    expect(Buffer.concat(chunks).equals(VALID_PDF_BUFFER)).toBe(true);

    await storage.deletePrivateObject({ key: "docs/test/sample.pdf" });
    expect(mockGridFs.files.size).toBe(0);
    await expect(
      storage.getPrivateObjectStream({ key: "docs/test/sample.pdf" })
    ).rejects.toThrow(ServiceUnavailableError);
  });
});
