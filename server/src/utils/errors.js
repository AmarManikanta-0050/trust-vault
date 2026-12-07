export class AppError extends Error {
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR", isOperational = true) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request", code = "BAD_REQUEST") {
    super(message, 400, code, true);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, 401, code, true);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to access this resource",
    code = "FORBIDDEN"
  ) {
    super(message, 403, code, true);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource unavailable", code = "NOT_FOUND") {
    super(message, 404, code, true);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", code = "CONFLICT") {
    super(message, 409, code, true);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = "Maximum upload size is 10 MB", code = "FILE_TOO_LARGE") {
    super(message, 413, code, true);
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor(
    message = "This file type is not supported",
    code = "UNSUPPORTED_FILE_TYPE"
  ) {
    super(message, 415, code, true);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = "Too many requests. Please try again later.",
    code = "RATE_LIMITED"
  ) {
    super(message, 429, code, true);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "Document service temporarily unavailable",
    code = "SERVICE_UNAVAILABLE"
  ) {
    super(message, 503, code, true);
  }
}

export class InternalServerError extends AppError {
  constructor(message = "Internal server error", code = "INTERNAL_ERROR") {
    super(message, 500, code, false);
  }
}
