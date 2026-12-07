import { Router } from "express";
import {
  create,
  list,
  revoke,
  updatePermission,
} from "../controllers/share.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorizeDocument } from "../middleware/authorizeDocument.js";

export function createShareRouter() {
  const router = Router({ mergeParams: true });

  router.use(authenticate);
  router.use(authorizeDocument("owner"));

  router.post("/", create);
  router.get("/", list);
  router.patch("/:shareId", updatePermission);
  router.delete("/:shareId", revoke);

  return router;
}
