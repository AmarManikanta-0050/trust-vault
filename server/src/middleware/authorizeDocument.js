import { authorizeDocumentAccess } from "../services/permission.service.js";

export function authorizeDocument(requiredPermission = "metadata") {
  return async (req, _res, next) => {
    try {
      const access = await authorizeDocumentAccess({
        user: req.user,
        documentId: req.params.id,
        requiredPermission,
      });

      req.document = access.document;
      req.documentAccess = access;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
