import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import { AuditEvent } from "../models/AuditEvent.js";
import { AuditHead } from "../models/AuditHead.js";
import { Document } from "../models/Document.js";
import { Session } from "../models/Session.js";
import { Share } from "../models/Share.js";
import { User } from "../models/User.js";

describe("Mongoose Models (PRD Section 7)", () => {
  it("enforces User schema fields, defaults, normalization, indexes, and hidden secrets", () => {
    const user = new User({
      fullName: "  Alice Example ",
      username: " Alice_01 ",
      email: " Alice@Example.COM ",
      passwordHash: "$2b$12$hashedpasswordvalue",
      verificationTokenHash: "hashed-verify-token",
    });

    const validationError = user.validateSync();
    expect(validationError).toBeUndefined();
    expect(user.fullName).toBe("Alice Example");
    expect(user.username).toBe("alice_01");
    expect(user.email).toBe("alice@example.com");
    expect(user.accountRole).toBe("user");
    expect(user.emailVerified).toBe(false);
    expect(user.accountStatus).toBe("active");

    expect(User.schema.path("passwordHash").options.select).toBe(false);
    expect(User.schema.path("verificationTokenHash").options.select).toBe(false);
    expect(User.schema.path("verificationExpiresAt").options.select).toBe(false);

    const serialized = user.toJSON();
    expect(serialized.passwordHash).toBeUndefined();
    expect(serialized.verificationTokenHash).toBeUndefined();

    const indexes = User.schema.indexes();
    expect(indexes).toContainEqual([{ email: 1 }, expect.objectContaining({ unique: true })]);
    expect(indexes).toContainEqual([{ username: 1 }, expect.objectContaining({ unique: true })]);
  });

  it("enforces Session schema fields, defaults, indexes, and hidden refreshTokenHash", () => {
    const session = new Session({
      userId: new mongoose.Types.ObjectId(),
      refreshTokenHash: "sha256-refresh-hash",
      expiresAt: new Date(Date.now() + 60_000),
    });

    expect(session.validateSync()).toBeUndefined();
    expect(session.status).toBe("active");
    expect(session.revokedAt).toBeNull();
    expect(Session.schema.path("refreshTokenHash").options.select).toBe(false);
    expect(Session.schema.path("createdAt").options.immutable).toBe(true);
    expect(session.toJSON().refreshTokenHash).toBeUndefined();

    const indexes = Session.schema.indexes();
    expect(indexes).toContainEqual([{ userId: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ expiresAt: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ userId: 1, status: 1 }, expect.any(Object)]);
  });

  it("enforces Document schema fields, immutable ownerId, and indexes", () => {
    const doc = new Document({
      ownerId: new mongoose.Types.ObjectId(),
      originalName: "contract.pdf",
      storageKey: "docs/private-uuid-key.pdf",
      extension: "PDF",
      mimeType: "Application/PDF",
      fileSize: 2048,
      checksum: "sha256-checksum",
    });

    expect(doc.validateSync()).toBeUndefined();
    expect(doc.status).toBe("active");
    expect(doc.extension).toBe("pdf");
    expect(doc.mimeType).toBe("application/pdf");
    expect(doc.deletedAt).toBeNull();
    expect(Document.schema.path("ownerId").options.immutable).toBe(true);
    expect(Document.schema.path("uploadedAt").options.immutable).toBe(true);

    const indexes = Document.schema.indexes();
    expect(indexes).toContainEqual([{ ownerId: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ status: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ uploadedAt: -1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ ownerId: 1, status: 1 }, expect.any(Object)]);
  });

  it("enforces Share permission/status enums and partial unique active index", () => {
    const share = new Share({
      documentId: new mongoose.Types.ObjectId(),
      ownerId: new mongoose.Types.ObjectId(),
      recipientId: new mongoose.Types.ObjectId(),
      permission: "view",
    });

    expect(share.validateSync()).toBeUndefined();
    expect(share.status).toBe("active");
    expect(share.revokedAt).toBeNull();

    const invalidShare = new Share({
      documentId: new mongoose.Types.ObjectId(),
      ownerId: new mongoose.Types.ObjectId(),
      recipientId: new mongoose.Types.ObjectId(),
      permission: "admin",
    });
    expect(invalidShare.validateSync()).toBeDefined();

    const indexes = Share.schema.indexes();
    expect(indexes).toContainEqual([
      { documentId: 1, recipientId: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { status: "active" },
      }),
    ]);
  });

  it("enforces AuditEvent immutability, unique indexes, and allows nullable documentId", async () => {
    const event = new AuditEvent({
      eventId: "evt-001",
      sequence: 1,
      actorId: null,
      actorType: "anonymous",
      action: "LOGIN_FAILED",
      documentId: null,
      targetUserId: null,
      outcome: "failure",
      reason: "Invalid credentials",
      previousHash: "0".repeat(64),
      currentHash: "a".repeat(64),
    });

    expect(event.validateSync()).toBeUndefined();
    expect(AuditEvent.schema.path("currentHash").options.immutable).toBe(true);

    const indexes = AuditEvent.schema.indexes();
    expect(indexes).toContainEqual([{ eventId: 1 }, expect.objectContaining({ unique: true })]);
    expect(indexes).toContainEqual([{ sequence: 1 }, expect.objectContaining({ unique: true })]);
    expect(indexes).toContainEqual([{ documentId: 1, timestamp: -1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ actorId: 1, timestamp: -1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ timestamp: -1 }, expect.any(Object)]);

    await expect(AuditEvent.updateOne({ eventId: "evt-001" }, { outcome: "success" })).rejects.toThrow(
      /append-only/i
    );
    await expect(AuditEvent.deleteOne({ eventId: "evt-001" })).rejects.toThrow(
      /append-only/i
    );
  });

  it("enforces AuditHead main-audit-chain singleton id and sequence fields", () => {
    const head = new AuditHead({
      latestSequence: 0,
      latestHash: "0".repeat(64),
    });

    expect(head.validateSync()).toBeUndefined();
    expect(head._id).toBe("main-audit-chain");
  });
});
