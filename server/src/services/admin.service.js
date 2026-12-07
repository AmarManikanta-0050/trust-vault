import mongoose from "mongoose";
import { Document } from "../models/Document.js";
import { Session } from "../models/Session.js";
import { Share } from "../models/Share.js";
import { User } from "../models/User.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../utils/errors.js";
import { recordAuditEvent, runWithAuditTransaction } from "./audit.service.js";
import { sanitizeUser } from "./auth.service.js";
import { sanitizeDocument } from "./document.service.js";
import {
  ALLOWED_SHARE_PERMISSIONS,
  resolveRecipient,
  sanitizeShare,
} from "./share.service.js";

function requireNonEmptyReason(payload) {
  const reason =
    typeof payload?.reason === "string" ? payload.reason.trim() : "";
  if (!reason) {
    throw new BadRequestError(
      "A non-empty reason is required for administrative actions",
      "REASON_REQUIRED"
    );
  }
  return reason;
}

export async function listAllUsers({ query = {} }) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.status === "active" || query.status === "disabled") {
    filter.accountStatus = query.status;
  }
  if (query.role === "user" || query.role === "admin") {
    filter.accountRole = query.role;
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(sanitizeUser),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function updateUserAccountStatus({ admin, targetUserId, payload }) {
  if (!targetUserId || !mongoose.Types.ObjectId.isValid(String(targetUserId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const nextStatus = payload?.status ?? payload?.accountStatus;
  if (nextStatus !== "active" && nextStatus !== "disabled") {
    throw new BadRequestError(
      "Account status must be 'active' or 'disabled'",
      "VALIDATION_ERROR"
    );
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser) {
    throw new NotFoundError("User not found", "USER_NOT_FOUND");
  }

  if (targetUser._id.equals(admin._id) && nextStatus === "disabled") {
    throw new BadRequestError(
      "Administrators cannot disable their own account",
      "VALIDATION_ERROR"
    );
  }

  const oldStatus = targetUser.accountStatus;
  const reason =
    typeof payload?.reason === "string" && payload.reason.trim()
      ? payload.reason.trim()
      : `Account status updated to ${nextStatus}`;

  await runWithAuditTransaction(async (session) => {
    targetUser.accountStatus = nextStatus;
    await targetUser.save(session ? { session } : undefined);

    if (nextStatus === "disabled") {
      await Session.updateMany(
        { userId: targetUser._id, status: "active" },
        { $set: { status: "revoked", revokedAt: new Date() } },
        session ? { session } : undefined
      );
    }

    await recordAuditEvent(
      {
        actorId: admin._id,
        actorType: "admin",
        action: "ADMIN_USER_STATUS_CHANGE",
        targetUserId: targetUser._id,
        outcome: "success",
        reason,
        metadata: { oldStatus, newStatus: nextStatus },
      },
      { session }
    );
  });

  return sanitizeUser(targetUser);
}

export async function adminShareDocument({ admin, documentId, payload }) {
  const reason = requireNonEmptyReason(payload);

  if (!documentId || !mongoose.Types.ObjectId.isValid(String(documentId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const permission = payload?.permission;
  if (!ALLOWED_SHARE_PERMISSIONS.has(permission)) {
    throw new BadRequestError(
      "Permission must be 'view' or 'download'",
      "VALIDATION_ERROR"
    );
  }

  const document = await Document.findById(documentId);
  if (!document || document.status !== "active") {
    throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
  }

  const recipient = await resolveRecipient(payload);
  if (!recipient) {
    throw new NotFoundError("Recipient user not found", "USER_NOT_FOUND");
  }

  if (recipient._id.equals(document.ownerId)) {
    throw new BadRequestError(
      "Cannot create a share record for the document owner",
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
        actorId: admin._id,
        actorType: "admin",
        action: "ADMIN_DOCUMENT_SHARE",
        documentId: document._id,
        targetUserId: recipient._id,
        outcome: "success",
        reason,
        metadata: {
          permission,
          shareId: createdShare._id.toString(),
        },
      },
      { session }
    );

    return createdShare;
  });

  return sanitizeShare(share, recipient);
}

export async function adminRevokeDocumentShare({ admin, documentId, payload }) {
  const reason = requireNonEmptyReason(payload);

  if (!documentId || !mongoose.Types.ObjectId.isValid(String(documentId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const document = await Document.findById(documentId);
  if (!document) {
    throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
  }

  let share = null;
  if (payload?.shareId) {
    if (!mongoose.Types.ObjectId.isValid(String(payload.shareId))) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    share = await Share.findById(payload.shareId);
    if (share && !share.documentId.equals(document._id)) {
      share = null;
    }
  } else if (payload?.recipientId) {
    if (!mongoose.Types.ObjectId.isValid(String(payload.recipientId))) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    share = await Share.findOne({
      documentId: document._id,
      recipientId: payload.recipientId,
      status: "active",
    });
  } else {
    throw new BadRequestError(
      "shareId or recipientId is required",
      "VALIDATION_ERROR"
    );
  }

  if (!share) {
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
        actorId: admin._id,
        actorType: "admin",
        action: "ADMIN_DOCUMENT_REVOKE",
        documentId: document._id,
        targetUserId: share.recipientId,
        outcome: "success",
        reason,
        metadata: { shareId: share._id.toString() },
      },
      { session }
    );
  });

  return sanitizeShare(share);
}

export async function adminDeleteDocument({ admin, documentId, payload }) {
  const reason = requireNonEmptyReason(payload);

  if (!documentId || !mongoose.Types.ObjectId.isValid(String(documentId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const document = await Document.findById(documentId);
  if (!document || document.status !== "active") {
    throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
  }

  await runWithAuditTransaction(async (session) => {
    document.status = "deleted";
    document.deletedAt = new Date();
    await document.save(session ? { session } : undefined);

    await recordAuditEvent(
      {
        actorId: admin._id,
        actorType: "admin",
        action: "ADMIN_DOCUMENT_DELETE",
        documentId: document._id,
        targetUserId: document.ownerId,
        outcome: "success",
        reason,
      },
      { session }
    );
  });

  return sanitizeDocument(document);
}
