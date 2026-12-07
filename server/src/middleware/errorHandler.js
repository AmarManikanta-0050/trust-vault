import multer from "multer";
import { getConfig } from "../config/environment.js";
import { AppError, NotFoundError } from "../utils/errors.js";

export function notFoundHandler(_req, _res, next) {
  next(new NotFoundError("Route not found"));
}

function normalizeError(err) {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      isOperational: err.isOperational,
    };
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return {
        statusCode: 413,
        code: "FILE_TOO_LARGE",
        message: "Maximum upload size is 10 MB",
        isOperational: true,
      };
    }

    return {
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Invalid file upload request",
      isOperational: true,
    };
  }

  if (
    err?.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && err.status === 400)
  ) {
    return {
      statusCode: 400,
      code: "BAD_REQUEST",
      message: "Invalid JSON payload",
      isOperational: true,
    };
  }

  if (err?.name === "ValidationError") {
    const messages = Object.values(err.errors || {})
      .map((item) => item?.message)
      .filter(Boolean);
    return {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: messages.length > 0 ? messages[0] : "Invalid request data",
      isOperational: true,
    };
  }

  if (err?.name === "CastError") {
    return {
      statusCode: 400,
      code: "INVALID_ID",
      message: "Invalid identifier format",
      isOperational: true,
    };
  }

  if (err?.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    const isAccountField = keys.some(
      (key) => key === "email" || key === "username"
    );
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: isAccountField
        ? "Email or username is already registered"
        : "Resource already exists",
      isOperational: true,
    };
  }

  if (
    err?.name === "JsonWebTokenError" ||
    err?.name === "TokenExpiredError"
  ) {
    return {
      statusCode: 401,
      code: "UNAUTHORIZED",
      message: "Please log in again",
      isOperational: true,
    };
  }

  if (err?.message === "Origin not allowed by CORS") {
    return {
      statusCode: 403,
      code: "CORS_FORBIDDEN",
      message: "Origin not allowed",
      isOperational: true,
    };
  }

  return {
    statusCode: 500,
    code: "INTERNAL_ERROR",
    message: "Internal server error",
    isOperational: false,
  };
}

export function errorHandler(err, req, res, _next) {
  const normalized = normalizeError(err);
  const { nodeEnv } = getConfig();

  if (!normalized.isOperational && nodeEnv !== "test") {
    console.error("Unhandled server error:", {
      name: err?.name || "Error",
      code: normalized.code,
      method: req.method,
      path: req.originalUrl,
    });
  }

  return res.status(normalized.statusCode).json({
    success: false,
    message: normalized.message,
    code: normalized.code,
  });
}
