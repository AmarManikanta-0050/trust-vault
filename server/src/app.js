import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { getConfig } from "./config/environment.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAdminRouter } from "./routes/admin.routes.js";
import { createAuditRouter } from "./routes/audit.routes.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createDocumentRouter } from "./routes/document.routes.js";
import { createUserRouter } from "./routes/user.routes.js";

export function createApp(options = {}) {
  const app = express();
  const config = getConfig();

  app.disable("x-powered-by");

  if (config.nodeEnv === "production") {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        const normalizedOrigin = origin
          ? origin.trim().replace(/\/+$/, "")
          : "";
        if (!normalizedOrigin || config.allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
      optionsSuccessStatus: 204,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "TrustVault API is healthy",
      data: { status: "ok" },
    });
  });

  app.use("/api/auth", createAuthRouter({ loginRateLimiter: options.loginRateLimiter }));
  app.use("/api/users", createUserRouter());
  app.use("/api/audit", createAuditRouter());
  app.use("/api/admin", createAdminRouter());
  app.use(
    "/api/documents",
    createDocumentRouter({
      documentService: options.documentService,
      storageService: options.storageService,
      gridFsBucket: options.gridFsBucket,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
