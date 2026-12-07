# TrustVault

> Secure document-sharing platform built on the **MERN stack** (MongoDB, Express, React, Node.js) with **Cloudflare R2** object storage.

---

## Overview

TrustVault enables document owners to upload, share, and manage sensitive documents with strict server-side access control, instant share revocation, granular permissions, and a tamper-evident audit trail. Every architectural and implementation choice is anchored to five core security guarantees documented in [THREATS.md](THREATS.md).

---

## Architecture & Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | React _(planned)_ | Authenticated UI for document upload, sharing, permission management, revocation, and audit log viewing |
| **Backend API** | Node.js + Express (`server/`) | Authentication, session revocation, central authorization (`G1`–`G4`), file validation, private R2 streaming, document sharing/revocation, and audit recording (`G5`) |
| **Database** | MongoDB + Mongoose | `User`, `Session`, `Document`, `Share`, `AuditEvent`, and `AuditHead` collections |
| **Object Storage** | Cloudflare R2 (`@aws-sdk/client-s3`) | Private document blob storage and Express-proxied streaming (`PutObjectCommand` / `GetObjectCommand` / `DeleteObjectCommand`, no public ACLs or presigned URLs) |

---

## Core Security Guarantees (G1–G5)

See [THREATS.md](THREATS.md) for threat scenarios, code mitigations, and test evidence for each guarantee:

- **G1 — Unauthorized Access:** Prevent unauthenticated or unauthorized access to API routes, metadata, and R2 document objects.
- **G2 — Immediate Revocation:** Revoked sessions and share grants lose access immediately on subsequent requests.
- **G3 — Permission Enforcement:** Enforce granular document permissions (`view` vs. `download`) and account roles strictly on the server.
- **G4 — Owner-Only Controls:** Restrict sharing, permission changes, revocation, and document deletion exclusively to verified owners.
- **G5 — Tamper-Evident Audit Trail:** Maintain an append-only, hash-chained audit trail with sequence tracking (`AuditEvent` and `AuditHead`).

---

## Features

### Implemented (`server/`)
- **MongoDB / Mongoose Data Models (PRD Section 7):**
  - `User` (unique normalized email & username, `passwordHash` hidden via `select: false` and `toJSON`, `accountRole` enum `user`/`admin`, `accountStatus` enum `active`/`disabled`)
  - `Session` (database-backed revocable sessions with hashed refresh tokens, expiration, and `revokedAt`)
  - `Document` (immutable `ownerId`, private `storageKey`, metadata, and soft-delete status)
  - `Share` (recipient `view`/`download` permissions, revocation status, partial unique index preventing duplicate active shares)
  - `AuditEvent` (immutable append-only event schema with query-level update/delete rejection hooks and unique `eventId`/`sequence` indexes)
  - `AuditHead` (singleton `main-audit-chain` head pointer tracking latest sequence and hash)
- **Authentication & Session Management (`/api/auth`):**
  - `POST /api/auth/register` — Validates input, enforces `bcrypt` password hashing, allows immediate login without email SMTP blocking, and prevents public registration from assigning `accountRole: "admin"`.
  - `POST /api/auth/login` — Authenticates by email or username, rejects disabled accounts, creates an active `Session` record in MongoDB, and issues a short-lived signed JWT inside an `HttpOnly`, `SameSite=Lax` cookie (`tv_access_token`).
  - `POST /api/auth/logout` — Revokes the active `Session` in MongoDB (`status: "revoked"`, `revokedAt`) and clears the auth cookie.
  - `GET /api/auth/me` — Verifies JWT, active MongoDB `Session`, and active MongoDB `User` before returning sanitized user details.
- **Verified User Search (`/api/users`):**
  - `GET /api/users/search?q=` — Restricted to authenticated, verified users (`requireVerified`); searches active, verified users by email or username (with escaped regex) and returns minimal `{ _id, fullName, username, email }`, excluding self and disabled/unverified accounts.
- **Private Document Upload, Access, Streaming & Deletion (`/api/documents`):**
  - `POST /api/documents` — Validates multipart uploads via `multer` memory storage (`10 MB` max), extension allowlist (`pdf`, `doc`, `docx`, `txt`, `xls`, `xlsx`, `ppt`, `pptx`, `png`, `jpg`, `jpeg`, `webp`), declared MIME type, `file-type` magic-byte signatures (plus strict UTF-8/control-char check for `.txt`), non-empty size, and safe normalized filenames. Generates backend UUID keys (`docs/<ownerId>/<uuid>.<ext>`), computes SHA-256 checksums, uploads to private Cloudflare R2 via `@aws-sdk/client-s3` (no public ACLs, no `getSignedUrl`), saves `Document` records (`status: "active"`), and performs compensating R2 deletion if the MongoDB write fails.
  - `GET /api/documents/owned` — Lists active documents owned by the authenticated user while excluding internal `storageKey`.
  - `GET /api/documents/shared` — Lists active documents shared with the authenticated user via active `Share` records, including `permission` (`"view"` or `"download"`) and excluding `storageKey`.
  - `GET /api/documents/:id` — Enforces live MongoDB authorization (`authorizeDocument("metadata")`) and returns sanitized metadata (excluding `storageKey`) for owners or active recipients.
  - `GET /api/documents/:id/preview` — Enforces `authorizeDocument("preview")`; streams supported formats (`pdf`, `png`, `jpg`, `jpeg`, `webp`, `txt`) directly from private R2 through Express with `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store, private`, and returns a restricted-preview JSON response for unsupported Office formats without downloading raw bytes from R2.
  - `GET /api/documents/:id/download` — Strictly enforces owner or `permission === "download"` (`authorizeDocument("download")`) and streams raw bytes from private R2 with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
  - `DELETE /api/documents/:id` — Enforces ownership (`authorizeDocument("owner")`) and soft-deletes the document (`status: "deleted"`, `deletedAt`), immediately blocking all subsequent access.
- **Document Sharing & Immediate Revocation (`/api/documents/:id/shares`):**
  - All endpoints strictly enforce `document.ownerId.equals(req.user._id)` on the server (`authorizeDocument("owner")`):
  - `POST /api/documents/:id/shares` — Grants `"view"` or `"download"` access to an active, verified recipient (rejecting self-sharing, unverified/disabled recipients, duplicate active shares, and non-owners).
  - `GET /api/documents/:id/shares` — Lists active share grants for the owned document.
  - `PATCH /api/documents/:id/shares/:shareId` — Verifies `share.documentId.equals(document._id)` and active status before updating `"view"` / `"download"` permission.
  - `DELETE /api/documents/:id/shares/:shareId` — Verifies `share.documentId.equals(document._id)` and immediately sets `status: "revoked"` and `revokedAt: new Date()`.
- **Security Middleware & Health Check:**
  - Central authorization engine ([permission.service.js](server/src/services/permission.service.js) & [authorizeDocument.js](server/src/middleware/authorizeDocument.js)) querying live MongoDB `User`, `Document`, and `Share` records on every protected request.
  - Dedicated `/api/auth/login` rate limiter (`express-rate-limit`) returning `429 RATE_LIMITED`.
  - Centralized `notFoundHandler` and `errorHandler` returning normalized JSON errors (`413` for `>10 MB`, `415` for unsupported/spoofed types, `503` for storage outages) without stack traces, DB URIs, filesystem paths, or secrets.
  - Security headers (`helmet`), strict origin-allowlisted credentialed CORS (`CLIENT_URL`), and `GET /api/health`.

### Pending Implementation
- Email verification endpoints, transactional hash-chained `audit.service.js`, admin routes, and the React `client/` application.

---

## Folder Structure

```text
trust-vault/
├── AGENTS.md                           # Permanent agent instructions & end-of-task documentation workflow
├── PRD.md                              # Product Requirements Document
├── README.md                           # Project overview, features, folder structure, and setup guide
├── THREATS.md                          # Threat model and security guarantees (G1–G5)
├── PROMPTS.md                          # Dated log of AI prompts, generated output, flaws caught, fixes, and commits
├── .gitignore                          # Git exclusions (.env, .env.*, !.env.example, node_modules/, dist/, build/, .DS_Store)
└── server/
    ├── .env.example                    # Required backend environment variable template
    ├── package.json                    # Backend dependencies and scripts
    ├── package-lock.json
    └── src/
        ├── app.js                      # Express app factory (Helmet, CORS, JSON parser, cookies, routes, error handlers)
        ├── server.js                   # Server entrypoint (config validation, MongoDB connection, graceful shutdown)
        ├── config/
        │   ├── database.js             # Mongoose connection / disconnection helpers
        │   ├── environment.js          # Env parsing and fail-closed startup validation
        │   └── storage.js              # Cloudflare R2 configuration & validation helpers
        ├── controllers/
        │   ├── auth.controller.js      # HTTP handlers for /api/auth/*
        │   ├── document.controller.js  # HTTP handlers for /api/documents/* (upload, list, preview, download, delete)
        │   ├── share.controller.js     # HTTP handlers for /api/documents/:id/shares/*
        │   └── user.controller.js      # HTTP handlers for /api/users/search
        ├── middleware/
        │   ├── authenticate.js         # JWT + live MongoDB Session & User verification middleware
        │   ├── authorizeDocument.js    # Route guard invoking authorizeDocumentAccess
        │   ├── errorHandler.js         # 404 handler and secret-safe centralized error middleware
        │   ├── rateLimit.js            # Login rate limiter (express-rate-limit)
        │   └── requireVerified.js      # Active + verified account guard for recipient search
        ├── models/
        │   ├── AuditEvent.js           # Append-only audit event schema
        │   ├── AuditHead.js            # Main audit chain head singleton schema
        │   ├── Document.js             # Document metadata schema with immutable ownerId & hidden storageKey in JSON
        │   ├── Session.js              # Revocable session schema
        │   ├── Share.js                # Document share ACL schema with partial unique active index
        │   └── User.js                 # User account schema with hidden password/token hashes
        ├── routes/
        │   ├── auth.routes.js          # /api/auth routes
        │   ├── document.routes.js      # /api/documents routes (upload, listing, access, streaming, delete, nested shares)
        │   ├── share.routes.js         # /api/documents/:id/shares owner-only routes
        │   └── user.routes.js          # /api/users routes
        ├── services/
        │   ├── auth.service.js         # Registration, login, session creation, and logout logic
        │   ├── document.service.js     # Private upload, compensating R2 rollback, listing, streaming, soft delete
        │   ├── permission.service.js   # Central live-MongoDB authorizeDocumentAccess engine
        │   ├── share.service.js        # Share creation, listing, permission update, and immediate revocation
        │   ├── storage.service.js      # Private Cloudflare R2 S3 client & stream wrapper (no public ACLs or presigned URLs)
        │   └── user.service.js         # Minimal verified-user search service
        ├── utils/
        │   ├── errors.js               # Operational AppError class hierarchy (400–503)
        │   ├── fileValidation.js       # Multer memory upload, extension/MIME/magic-byte & UTF-8 validation
        │   └── token.js                # JWT sign/verify, opaque token hashing, cookie option helpers
        └── tests/
            ├── auth.test.js            # Auth API, session revocation, rate limit, and error leak tests
            ├── authorization.test.js   # G1–G4 security tests (IDOR, revocation, view/download, owner controls, search)
            ├── documents.test.js       # Upload, >10MB (413), spoofing (415), rollback, and isolation tests
            └── models.test.js          # Mongoose schema, index, and immutability unit tests
```

---

## Setup

### Prerequisites
- **Node.js** (v22+ LTS recommended) and **npm**
- **MongoDB** (local instance or MongoDB Atlas URI)
- **Cloudflare R2** bucket and S3-compatible API credentials (for document storage features)

### Environment Variables (`server/.env`)
Copy `server/.env.example` to `server/.env` and set values (never commit `.env` or `.env.*`):

- **Required at startup / deployment:**
  - `PORT` (default `5000`)
  - `MONGODB_URI`
  - `JWT_ACCESS_SECRET`
  - `CLIENT_URL`
  - `R2_ACCOUNT_ID`
  - `R2_ACCESS_KEY_ID`
  - `R2_SECRET_ACCESS_KEY`
  - `R2_BUCKET_NAME`
  - `R2_ENDPOINT`
- **Optional tuning variables:** `NODE_ENV`, `JWT_ACCESS_EXPIRES_IN`, `SESSION_TTL_DAYS`, `BCRYPT_SALT_ROUNDS`, `COOKIE_SECURE`, `LOGIN_RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_MAX`

### Install, Run & Test

```bash
cd server
npm install
cp .env.example .env   # then fill in MONGODB_URI and JWT_ACCESS_SECRET

# Run unit & API integration tests (uses mocked Mongoose models)
npm test

# Start development server (requires MongoDB + JWT_ACCESS_SECRET)
npm run dev

# Start production server
npm start
```

---

## Project Governance & Workflow

- **Agent Rules:** [AGENTS.md](AGENTS.md)
- **Security Threat Model:** [THREATS.md](THREATS.md)
- **AI Development & Audit Log:** [PROMPTS.md](PROMPTS.md)
