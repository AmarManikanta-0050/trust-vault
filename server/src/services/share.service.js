import mongoose from "mongoose";
import { Share } from "../models/Share.js";
import { User } from "../models/User.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../utils/errors.js";
import { recordAuditEvent, runWithAuditTransaction } from "./audit.service.js";

export const ALLOWED_SHARE_PERMISSIONS = new Set(["view", "download"]);

export function sanitizeShare(share, recipientDoc = null) {
  const populatedRecipient =
    recipientDoc ||
    (share.recipientId &&
    typeof share.recipientId === "object" &&
    share.recipientId.username
      ? share.recipientId
      : null);

  const recipientId = populatedRecipient
    ? populatedRecipient._id.toString()
    : share.recipientId?.toString();

  return {
    id: share._id.toString(),
    documentId: share.documentId.toString(),
    ownerId: share.ownerId.toString(),
    recipientId,
    ...(populatedRecipient && {
      recipient: {
        _id: populatedRecipient._id.toString(),
        fullName: populatedRecipient.fullName,
        username: populatedRecipient.username,
        email: populatedRecipient.email,
      },
    }),
    permission: share.permission,
    status: share.status,
    createdAt: share.createdAt,
    updatedAt: share.updatedAt,
    revokedAt: share.revokedAt ?? null,
  };
}

function assertOwner({ owner, document }) {
  if (!owner?._id || !document?.ownerId?.equals(owner._id)) {
    throw new ForbiddenError("You do not have permission to access this resource");
  }
}

export async function resolveRecipient(payload) {
  if (!payload || typeof payload !== "object") {
    throw new BadRequestError("Request body is required", "VALIDATION_ERROR");
  }

  if (
    payload.recipientId !== undefined &&
    payload.recipientId !== null &&
    payload.recipientId !== ""
  ) {
    const id = String(payload.recipientId);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    return User.findById(id);
  }

  const rawIdentifier =
    payload.email ?? payload.username ?? payload.identifier ?? "";
  const normalized =
    typeof rawIdentifier === "string" ? rawIdentifier.trim().toLowerCase() : "";

  if (!normalized) {
    throw new BadRequestError("Recipient is required", "VALIDATION_ERROR");
  }

  return User.findOne({
    $or: [{ email: normalized }, { username: normalized }],
  });
}

export async function createShare({ owner, document, payload }) {
  assertOwner({ owner, document });

  const permission = payload?.permission;
  if (!ALLOWED_SHARE_PERMISSIONS.has(permission)) {
    throw new BadRequestError(
      "Permission must be 'view' or 'download'",
      "VALIDATION_ERROR"
    );
  }

  const recipient = await resolveRecipient(payload);
  if (!recipient) {
    throw new NotFoundError("Recipient user not found", "USER_NOT_FOUND");
  }

  if (recipient._id.equals(owner._id)) {
    throw new BadRequestError(
      "You cannot share a document with yourself",
      "SELF_SHARE_NOT_ALLOWED"
    );
  }

  if (recipient.accountStatus !== "active" || recipient.emailVerified !== true) {
    throw new BadRequestError(
      "Recipient account must be active and verified",
      "INVALID_RECIPIENT"
    );
  }

  const existingActive = await Share.findOne({
    documentId: document._id,
    recipientId: recipient._id,
    status: "active",
  });

  if (existingActive) {
    throw new ConflictError(
      "Document is already shared with this user",
      "DUPLICATE_SHARE"
    );
  }

  // Always derive ownerId from the verified document record, never from client input.
  const share = await runWithAuditTransaction(async (session) => {
    const sharePayload = {
      documentId: document._id,
      ownerId: document.ownerId,
      recipientId: recipient._id,
      permission,
      status: "active",
      revokedAt: null,
    };
    const created = session
      ? await Share.create([sharePayload], { session })
      : await Share.create(sharePayload);
    const createdShare = Array.isArray(created) ? created[0] : created;

    await recordAuditEvent(
      {
        actorId: owner._id,
        actorType: owner.accountRole || "user",
        action: "DOCUMENT_SHARE",
        documentId: document._id,
        targetUserId: recipient._id,
        outcome: "success",
        metadata: { permission, shareId: createdShare._id.toString() },
      },
      { session }
    );

    return createdShare;
  });

  return sanitizeShare(share, recipient);
}

export async function listDocumentShares({ owner, document }) {
  assertOwner({ owner, document });

  const shares = await Share.find({
    documentId: document._id,
    status: "active",
  })
    .populate({
      path: "recipientId",
      select: "_id fullName username email",
    })
    .sort({ createdAt: -1 });

  return shares.map((share) => sanitizeShare(share));
}

export async function updateSharePermission({
  owner,
  document,
  shareId,
  permission,
}) {
  assertOwner({ owner, document });

  if (!shareId || !mongoose.Types.ObjectId.isValid(String(shareId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  if (!ALLOWED_SHARE_PERMISSIONS.has(permission)) {
    throw new BadRequestError(
      "Permission must be 'view' or 'download'",
      "VALIDATION_ERROR"
    );
  }

  const share = await Share.findById(shareId);
  if (!share || !share.documentId.equals(document._id)) {
    throw new NotFoundError("Share record not found", "NOT_FOUND");
  }

  if (share.status !== "active") {
    throw new BadRequestError(
      "Cannot update a revoked share",
      "SHARE_REVOKED"
    );
  }

  const oldPermission = share.permission;
  await runWithAuditTransaction(async (session) => {
    share.permission = permission;
    await share.save(session ? { session } : undefined);

    await recordAuditEvent(
      {
        actorId: owner._id,
        actorType: owner.accountRole || "user",
        action: "SHARE_PERMISSION_CHANGE",
        documentId: document._id,
        targetUserId: share.recipientId,
        outcome: "success",
        metadata: {
          oldPermission,
          newPermission: permission,
          shareId: share._id.toString(),
        },
      },
      { session }
    );
  });

  return sanitizeShare(share);
}

export async function revokeShare({ owner, document, shareId }) {
  assertOwner({ owner, document });

  if (!shareId || !mongoose.Types.ObjectId.isValid(String(shareId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const share = await Share.findById(shareId);
  if (!share || !share.documentId.equals(document._id)) {
    throw new NotFoundError("Share record not found", "NOT_FOUND");
  }

  if (share.status !== "active") {
    throw new ConflictError("Share access is already revoked", "ALREADY_REVOKED");
  }

  await runWithAuditTransaction(async (session) => {
    share.status = "revoked";
    share.revokedAt = new Date();
    await share.save(session ? { session } : undefined);

    await recordAuditEvent(
      {
        actorId: owner._id,
        actorType: owner.accountRole || "user",
        action: "SHARE_REVOKE",
        documentId: document._id,
        targetUserId: share.recipientId,
        outcome: "success",
        metadata: { shareId: share._id.toString() },
      },
      { session }
    );
  });

  return sanitizeShare(share);
}
