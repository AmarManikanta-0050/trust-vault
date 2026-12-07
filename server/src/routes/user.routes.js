import { Router } from "express";
import { searchUsers } from "../controllers/user.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireVerified } from "../middleware/requireVerified.js";

export function createUserRouter() {
  const router = Router();

  router.use(authenticate);
  router.get("/search", requireVerified, searchUsers);

  return router;
}
