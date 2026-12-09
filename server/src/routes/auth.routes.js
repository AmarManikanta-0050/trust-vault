import { Router } from "express";
import {
  login,
  logout,
  me,
  register,
  session,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { createLoginRateLimiter } from "../middleware/rateLimit.js";

export function createAuthRouter(options = {}) {
  const router = Router();
  const loginRateLimiter =
    options.loginRateLimiter || createLoginRateLimiter();

  router.post("/register", register);
  router.post("/login", loginRateLimiter, login);
  router.post("/logout", authenticate, logout);
  router.get("/session", session);
  router.get("/me", authenticate, me);

  return router;
}
