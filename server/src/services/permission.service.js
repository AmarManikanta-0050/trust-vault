import mongoose from "mongoose";
import { Document } from "../models/Document.js";
import { Share } from "../models/Share.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "../utils/errors.js";

const VALID_PERMISSIONS = new Set(["metadata", "preview", "download", "owner"]);

export async function authorizeDocumentAccess({
  user,
  documentId,
  requiredPermission = "metadata",
}) {
  if (!user?._id) {
    throw new UnauthorizedError("Authentication required");
  }

  if (user.accountStatus !== "active") {
    throw new ForbiddenError("Account is disabled", "ACCOUNT_DISABLED");
  }

  if (user.emailVerified !== true) {
    throw new ForbiddenError("Verify your email first", "EMAIL_NOT_VERIFIED");
  }

  if (!VALID_PERMISSIONS.has(requiredPermission)) {
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  if (!documentId || !mongoose.Types.ObjectId.isValid(String(documentId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  // Always read fresh Document and Share records from MongoDB on every request.
  const document = await Document.findById(documentId);
  if (!document || document.status !== "active") {
    throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
  }

  if (document.ownerId.equals(user._id)) {
    return {
      document,
      accessRole: "owner",
      permission: "owner",
      share: null,
    };
  }

  if (requiredPermission === "owner") {
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  const share = await Share.findOne({
    documentId: document._id,
    recipientId: user._id,
    status: "active",
  });

  if (!share || share.status !== "active") {
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  if (requiredPermission === "download" && share.permission !== "download") {
    throw new ForbiddenError(
      "Download permission is required for this resource"
    );
  }

  if (
    (requiredPermission === "metadata" || requiredPermission === "preview") &&
    share.permission !== "view" &&
    share.permission !== "download"
  ) {
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  return {
    document,
    accessRole: "recipient",
    permission: share.permission,
    share,
  };
}
