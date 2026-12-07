import {
  listDocumentAudit,
  listOwnerDocumentsAudit,
} from "../services/audit.service.js";

export async function getMyDocumentsAudit(req, res, next) {
  try {
    const result = await listOwnerDocumentsAudit({
      user: req.user,
      query: req.query,
    });

    return res.status(200).json({
      success: true,
      message: "Audit events retrieved",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDocumentAudit(req, res, next) {
  try {
    const result = await listDocumentAudit({
      user: req.user,
      documentId: req.params.id,
      query: req.query,
    });

    return res.status(200).json({
      success: true,
      message: "Document audit events retrieved",
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}
