import {
  adminDeleteDocument,
  adminRevokeDocumentShare,
  adminShareDocument,
  listAllUsers,
  updateUserAccountStatus,
} from "../services/admin.service.js";
import {
  listGlobalAudit,
  verifyAuditChain,
} from "../services/audit.service.js";

export async function getUsers(req, res, next) {
  try {
    const result = await listAllUsers({ query: req.query });
    return res.status(200).json({
      success: true,
      message: "Users retrieved",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function patchUserStatus(req, res, next) {
  try {
    const user = await updateUserAccountStatus({
      admin: req.user,
      targetUserId: req.params.id,
      payload: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "User status updated",
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const result = await listGlobalAudit({ query: req.query });
    return res.status(200).json({
      success: true,
      message: "Global audit events retrieved",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditVerification(_req, res, next) {
  try {
    const result = await verifyAuditChain();
    return res.status(200).json({
      success: true,
      message: result.valid
        ? "Audit chain verification passed"
        : "Audit chain tampering detected",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function postAdminDocumentShare(req, res, next) {
  try {
    const share = await adminShareDocument({
      admin: req.user,
      documentId: req.params.id,
      payload: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Document shared by administrator",
      data: { share },
    });
  } catch (err) {
    return next(err);
  }
}

export async function postAdminDocumentRevoke(req, res, next) {
  try {
    const share = await adminRevokeDocumentShare({
      admin: req.user,
      documentId: req.params.id,
      payload: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Document share revoked by administrator",
      data: { share },
    });
  } catch (err) {
    return next(err);
  }
}

export async function postAdminDocumentDelete(req, res, next) {
  try {
    const document = await adminDeleteDocument({
      admin: req.user,
      documentId: req.params.id,
      payload: req.body,
    });

    return res.status(200).json({
      success: true,
      message: "Document soft-deleted by administrator",
      data: { document },
    });
  } catch (err) {
    return next(err);
  }
}
