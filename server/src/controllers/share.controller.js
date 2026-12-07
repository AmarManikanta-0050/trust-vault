import {
  createShare,
  listDocumentShares,
  revokeShare,
  updateSharePermission,
} from "../services/share.service.js";

export async function create(req, res, next) {
  try {
    const share = await createShare({
      owner: req.user,
      document: req.document,
      payload: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Document shared successfully",
      data: { share },
    });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const shares = await listDocumentShares({
      owner: req.user,
      document: req.document,
    });

    return res.status(200).json({
      success: true,
      message: "Document shares retrieved",
      data: { shares },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updatePermission(req, res, next) {
  try {
    const share = await updateSharePermission({
      owner: req.user,
      document: req.document,
      shareId: req.params.shareId,
      permission: req.body?.permission,
    });

    return res.status(200).json({
      success: true,
      message: "Share permission updated",
      data: { share },
    });
  } catch (err) {
    return next(err);
  }
}

export async function revoke(req, res, next) {
  try {
    const share = await revokeShare({
      owner: req.user,
      document: req.document,
      shareId: req.params.shareId,
    });

    return res.status(200).json({
      success: true,
      message: "Share access revoked",
      data: { share },
    });
  } catch (err) {
    return next(err);
  }
}
