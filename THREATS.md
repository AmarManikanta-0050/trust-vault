# TrustVault Threat Model & Security Guarantees

This document defines the threat model, trust boundaries, and core security guarantees (**G1–G5**) for **TrustVault** (MERN + Cloudflare R2 secure document-sharing platform). Per [AGENTS.md](AGENTS.md), threat scenarios, code mitigations, and test evidence below stay synchronized with implemented code.

---

## 1. System Scope, Assets & Trust Boundaries

### 1.1 Protected Assets
- **Document Blobs (Cloudflare R2):** Stored files that must never be publicly accessible or downloadable without valid authorization.
- **Document Metadata & ACLs (MongoDB):** Ownership records (`Document`), share grants (`Share`), permission levels, and revocation state.
- **Authentication & Signing Secrets:** Password hashes (`User.passwordHash`), refresh token hashes (`Session.refreshTokenHash`), JWT signing secret (`JWT_ACCESS_SECRET`), MongoDB URI (`MONGODB_URI`), and Cloudflare R2 API credentials (`R2_*`).
- **Audit Log Chain (MongoDB):** Append-only `AuditEvent` records and `AuditHead` chain state.

### 1.2 Trust Boundaries
- **Untrusted:** Browser client / React UI, incoming HTTP requests, cookies, query/body parameters, document filenames/uploads, and external callers.
- **Trusted (Server-Enforced):** Express/Node API middleware and services (`server/src/`), MongoDB persistence layer, and server-side Cloudflare R2 configuration/SDK calls.
- **Security Principle:** Client UI controls are purely UX; **all** guarantees (`G1`–`G5`) are enforced server-side and fail closed.

---

## 2. Guarantees Overview

| ID | Guarantee | Core Security Objective | Implementation Status |
| :--- | :--- | :--- | :--- |
| **G1** | **Unauthorized Access** | Block all unauthenticated or unauthorized access to API endpoints, metadata, and R2 blobs | Partial (Auth, private R2 upload, file validation, and private default isolation active; Preview/download streaming pending) |
| **G2** | **Immediate Revocation** | Ensure revoked sessions and share access take effect immediately with no stale access window | Partial (Session revocation & revoked-share filtering in `/api/documents/shared` active; Share revoke endpoints pending) |
| **G3** | **Permission Enforcement** | Enforce exact granted roles and permission levels server-side on every action | Partial (Registration role lock & `/api/documents/shared` permission exposure active; Preview/download enforcement pending) |
| **G4** | **Owner-Only Controls** | Restrict sharing, permission updates, revocation, and deletion strictly to document owners | Partial (`Document.ownerId` immutable schema active; Owner-check endpoints pending) |
| **G5** | **Tamper-Evident Audit Trail** | Record security events in an append-only, tamper-detectable audit log | Partial (`AuditEvent` immutable schema & `AuditHead` schema active; Transactional `audit.service.js` pending) |

---

## 3. Security Guarantees (G1–G5)

### G1 — Unauthorized Access

- **Guarantee Statement:**  
  No unauthenticated user, disabled account, forged/expired session, or unauthorized principal may access protected API routes, read document metadata/contents, obtain Cloudflare R2 access, or extract secrets via error responses.
- **Threat Scenarios:**
  - Direct API requests without an auth cookie or with an expired, forged, or malformed JWT.
  - Password brute-force / credential-stuffing attacks against `POST /api/auth/login`.
  - Account enumeration via differing error responses or timing on invalid login identifiers.
  - Disabled users (`accountStatus: "disabled"`) attempting to log in or call protected endpoints.
  - Accidental exposure of stack traces, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `R2_SECRET_ACCESS_KEY`, or `passwordHash` in API responses or Git commits.
  - Direct access attempts against Cloudflare R2 object keys/URLs (guessing object paths, abusing `storageKey` leaks, or public bucket exposure) and unauthorized listing/access to unshared documents.
  - Malicious file uploads: executables or binaries disguised with spoofed extensions/MIME headers, oversized (`>10 MB`) payloads, empty files, or path-traversal filenames.
- **Code Mitigations:**
  - [authenticate.js](server/src/middleware/authenticate.js): Rejects missing/malformed cookies (`401`), verifies HS256 JWT signature/expiry via [token.js](server/src/utils/token.js), and queries MongoDB for both an active, unexpired `Session` and an `active` `User` on every protected request (including all `/api/documents` routes before `multer` runs).
  - [auth.service.js](server/src/services/auth.service.js) & [auth.controller.js](server/src/controllers/auth.controller.js): Uses `bcrypt` password hashing, performs dummy `bcrypt.compare` on missing accounts with uniform `"Invalid email or password"` error (`401`), blocks disabled accounts (`403`), and issues JWTs solely inside `HttpOnly`, `SameSite=Lax` cookies (`tv_access_token`).
  - [storage.service.js](server/src/services/storage.service.js): Configures `@aws-sdk/client-s3` for private Cloudflare R2 (`PutObjectCommand` / `DeleteObjectCommand`), never sets public ACLs, never generates presigned URLs (`getSignedUrl` is never imported or used), and masks storage errors behind `503`.
  - [fileValidation.js](server/src/utils/fileValidation.js): Enforces `10 MB` limit in `multer.memoryStorage()`, 12-extension allowlist, declared MIME allowlist, `file-type` magic-byte verification (plus strict UTF-8 / control-char validation for `.txt`), non-empty checks, and safe filename normalization.
  - [document.service.js](server/src/services/document.service.js) & [Document.js](server/src/models/Document.js): Uses server-generated UUID `storageKey` (`docs/<ownerId>/<uuid>.<ext>`), computes SHA-256 `checksum`, strips `storageKey` from API DTOs and `toJSON`, isolates `GET /api/documents/owned` and `GET /api/documents/shared` to `req.user._id`, and executes compensating R2 deletion on DB save failure.
  - [rateLimit.js](server/src/middleware/rateLimit.js): Rate limits `POST /api/auth/login` (`429 RATE_LIMITED`).
  - [User.js](server/src/models/User.js) & [Session.js](server/src/models/Session.js): Mark `passwordHash`, `verificationTokenHash`, `verificationExpiresAt`, and `refreshTokenHash` as `select: false` and strip them in `toJSON`.
  - [errorHandler.js](server/src/middleware/errorHandler.js), [environment.js](server/src/config/environment.js), [storage.js](server/src/config/storage.js), [app.js](server/src/app.js), and [.gitignore](.gitignore): Fail closed when `MONGODB_URI` or `JWT_ACCESS_SECRET` are missing, enforce strict origin-allowlisted CORS with `helmet()`, normalize Multer `LIMIT_FILE_SIZE` (`413`), scrub stack traces and secrets from HTTP error payloads, and ignore `.env` / `.env.*` while tracking `server/.env.example`.
  - _Pending implementation:_ Authenticated preview/download content streaming routes and document-level authorization middleware.
- **Test Cases:**
  - [auth.test.js](server/src/tests/auth.test.js): Verifies missing/forged/orphan JWT rejection (`401`), disabled user rejection at login and `/api/auth/me` (`403`), uniform unknown-user failure (`401`), login rate limiting (`429`), zero stack/secret leakage in `500`/`400`/`404` responses, fail-closed startup/storage config checks, and `HttpOnly; SameSite=Lax` cookie attributes.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies unauthenticated `/api/documents` rejection (`401`), private R2 upload with UUID `storageKey` (no `ACL`, no `storageKey` leaked in response), `>10 MB` rejection (`413`), spoofed executable/PNG/ZIP/invalid-UTF-8 rejections (`415`), empty/dot-only/traversal filename rejections (`400`), compensating R2 `DeleteObjectCommand` rollback on MongoDB save failure, and private-by-default isolation between users.
  - [models.test.js](server/src/tests/models.test.js): Verifies hidden secret fields (`select: false` and `toJSON` stripping) and unique indexes on `User`.
  - _Coverage gap:_ Tests currently use mocked Mongoose model queries and a mocked `@aws-sdk/client-s3` client (`vi.fn()`) rather than a live MongoDB instance or live Cloudflare R2 bucket.

---

### G2 — Immediate Revocation

- **Guarantee Statement:**  
  Once a session is logged out/revoked or a document owner revokes a recipient's share grant, all subsequent requests using that session or share fail immediately.
- **Threat Scenarios:**
  - Attacker or stale client replays a previously captured JWT auth cookie after the user calls `POST /api/auth/logout`.
  - Attacker continues calling protected routes after their `Session` expires or is marked `revoked` in MongoDB.
  - Recipient continues accessing a document via cached JWT claims or old URLs after share revocation _(applicable once document/share routes are added)_.
- **Code Mitigations:**
  - [auth.service.js](server/src/services/auth.service.js) (`logoutSession`) & [auth.controller.js](server/src/controllers/auth.controller.js) (`logout`): Marks `Session.status = "revoked"` with `revokedAt` in MongoDB and clears the `tv_access_token` cookie.
  - [authenticate.js](server/src/middleware/authenticate.js): Checks live `Session` state (`status === "active"`, `revokedAt === null`, `expiresAt > now`, matching `userId`) in MongoDB on every protected request so JWTs cannot outlive DB revocation.
  - [Share.js](server/src/models/Share.js) & [document.service.js](server/src/services/document.service.js): Defines `status: ["active", "revoked"]`, `revokedAt`, and a partial unique index for `{ documentId, recipientId }` where `status: "active"`; `GET /api/documents/shared` queries only `status: "active"` shares pointing to `status: "active"` documents.
  - _Pending implementation:_ Document share revocation endpoints and live share-status check prior to serving metadata or streaming R2 files.
- **Test Cases:**
  - [auth.test.js](server/src/tests/auth.test.js): Verifies `POST /api/auth/logout` sets DB `Session.status = "revoked"` and replaying the exact captured cookie on `GET /api/auth/me` returns `401`; verifies expired DB `Session` returns `401` even with an unexpired JWT.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies revoked `Share` records and soft-deleted documents are excluded from `GET /api/documents/shared`.
  - [models.test.js](server/src/tests/models.test.js): Verifies `Share` revocation fields and partial unique active index definition.
  - _Coverage gap:_ Document-level share revocation API mutation tests are pending share route implementation.

---

### G3 — Permission Enforcement

- **Guarantee Statement:**  
  Authenticated principals may hold only server-assigned roles (`accountRole`) and perform only operations allowed by their active permission tier (`view` vs. `download` or owner access), enforced strictly on the backend.
- **Threat Scenarios:**
  - Public registration mass-assignment attack passing `accountRole: "admin"`, `emailVerified: true`, or `accountStatus: "active"` in `POST /api/auth/register`.
  - Vertical/horizontal privilege escalation where a `view`-only recipient calls a `download` or `share` API endpoint directly _(applicable once document/share routes are added)_.
  - Parameter tampering (`role`, `permission`, `ownerId`) in share or document mutations.
- **Code Mitigations:**
  - [auth.service.js](server/src/services/auth.service.js) (`registerUser`): Explicitly allowlists `{ fullName, username, email, password }` and hardcodes `accountRole: "user"`, `emailVerified: false`, and `accountStatus: "active"`, ignoring any client-supplied privilege fields.
  - [document.service.js](server/src/services/document.service.js) (`listSharedDocuments`): Returns the server-stored `permission` (`"view"` or `"download"`) from active MongoDB `Share` records.
  - [User.js](server/src/models/User.js) & [Share.js](server/src/models/Share.js): Enforce strict Mongoose enums (`accountRole: ["user", "admin"]`, `permission: ["view", "download"]`).
  - _Pending implementation:_ `authorizeDocumentAccess` service, `requireVerified` / `requireAdmin` / `authorizeDocument` middleware, and document preview/download routes.
- **Test Cases:**
  - [auth.test.js](server/src/tests/auth.test.js): Verifies `POST /api/auth/register` with injected `accountRole: "admin"`, `emailVerified: true`, and `accountStatus: "disabled"` persists and returns `accountRole: "user"`, `emailVerified: false`, `accountStatus: "active"`.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies `GET /api/documents/shared` returns the recipient's active share `permission` (`"view"`).
  - [models.test.js](server/src/tests/models.test.js): Verifies `Share` rejects unrecognized permissions (`"admin"`).
  - _Coverage gap:_ Document `view` vs. `download` endpoint authorization tests are pending preview/download routes.

---

### G4 — Owner-Only Controls

- **Guarantee Statement:**  
  Only the verified owner of a document may share it, modify recipient permissions, revoke access, or soft-delete the document and manage its Cloudflare R2 object lifecycle.
- **Threat Scenarios:**
  - Non-owner recipient attempts to share another user's document, elevate permissions, revoke shares, or delete the document.
  - Client supplies or attempts to overwrite `document.ownerId` during creation or updates.
- **Code Mitigations:**
  - [Document.js](server/src/models/Document.js) & [document.service.js](server/src/services/document.service.js): Marks `ownerId` as `required: true, immutable: true` at the schema level and derives `ownerId` strictly from authenticated `req.user._id` on upload (never from `req.body`).
  - [Share.js](server/src/models/Share.js): Models explicit `ownerId`, `documentId`, and `recipientId` references and indexes `{ ownerId, documentId }`.
  - _Pending implementation:_ Explicit `document.ownerId.equals(req.user._id)` ownership guard on share, revoke, permission update, and delete endpoints.
- **Test Cases:**
  - [documents.test.js](server/src/tests/documents.test.js): Verifies uploaded documents bind `ownerId` to the authenticated uploader (`req.user.id`) and `GET /api/documents/owned` isolates results to the owner.
  - [models.test.js](server/src/tests/models.test.js): Verifies `Document.schema.path("ownerId").options.immutable === true`.
  - _Coverage gap:_ Non-owner HTTP `403` API integration tests are pending share/delete routes.

---

### G5 — Tamper-Evident Audit Trail

- **Guarantee Statement:**  
  Every security-relevant action is recorded in an append-only, hash-chained audit trail (`AuditEvent` + `AuditHead`) where retroactive modification, insertion, or deletion is prevented at the API layer and detectable via cryptographic verification.
- **Threat Scenarios:**
  - Application query or admin endpoint attempts to edit or delete existing `AuditEvent` documents to cover unauthorized access.
  - Sequence collisions or non-deterministic ordering across concurrent audit writes.
  - Secret leakage (passwords, cookies, JWTs) inside `AuditEvent.metadata`.
- **Code Mitigations:**
  - [AuditEvent.js](server/src/models/AuditEvent.js): Marks all event fields `immutable: true`, defines unique indexes on `eventId` and `sequence`, defines `outcome: ["success", "failure", "denied"]`, allows `documentId` and `actorId` to be `null` for auth/denied events, and registers Mongoose pre-hooks blocking `updateOne`, `updateMany`, `findOneAndUpdate`, `replaceOne`, `deleteOne`, `deleteMany`, `findOneAndDelete`, and `findOneAndRemove`.
  - [AuditHead.js](server/src/models/AuditHead.js): Models the singleton chain head (`_id: "main-audit-chain"`, `latestSequence`, `latestHash`, `updatedAt`).
  - _Pending implementation:_ Canonical JSON SHA-256 hash chaining (`auditHash.js`), transactional `audit.service.js` wired into auth/document/share/admin actions, external checkpoints, and chain verification script/endpoints.
- **Test Cases:**
  - [models.test.js](server/src/tests/models.test.js): Verifies `AuditEvent` immutability flags, unique `eventId`/`sequence` indexes, nullable `documentId`/`actorId`, `AuditHead` `_id === "main-audit-chain"`, and rejection of `AuditEvent.updateOne` / `AuditEvent.deleteOne`.
  - _Coverage gap:_ Hash-chain integrity, transaction rollback on audit failure, and tamper-detection tests are pending `audit.service.js`.

---

## 4. Threat-to-Guarantee Verification Matrix

| Guarantee | Primary Threat Focus | Code Location(s) | Test Suite(s) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **G1** | Unauthenticated, disabled, brute-force, spoofing, secret/storageKey leak | [authenticate.js](server/src/middleware/authenticate.js), [storage.service.js](server/src/services/storage.service.js), [fileValidation.js](server/src/utils/fileValidation.js), [document.service.js](server/src/services/document.service.js), [rateLimit.js](server/src/middleware/rateLimit.js), [errorHandler.js](server/src/middleware/errorHandler.js) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [models.test.js](server/src/tests/models.test.js) | Auth & private upload active (22/22 passing); Streaming pending |
| **G2** | Stale JWT replay after logout/revocation & revoked-share filtering | [authenticate.js](server/src/middleware/authenticate.js), [auth.service.js](server/src/services/auth.service.js), [document.service.js](server/src/services/document.service.js), [Session.js](server/src/models/Session.js), [Share.js](server/src/models/Share.js) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [models.test.js](server/src/tests/models.test.js) | Session revocation & share filtering active; Share revoke API pending |
| **G3** | Registration admin escalation, invalid permissions, share permission DTO | [auth.service.js](server/src/services/auth.service.js), [document.service.js](server/src/services/document.service.js), [User.js](server/src/models/User.js), [Share.js](server/src/models/Share.js) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [models.test.js](server/src/tests/models.test.js) | Registration lock & shared permission listing active; Access guards pending |
| **G4** | Server-derived ownership, owner isolation & immutability | [Document.js](server/src/models/Document.js), [document.service.js](server/src/services/document.service.js), [Share.js](server/src/models/Share.js) | [documents.test.js](server/src/tests/documents.test.js), [models.test.js](server/src/tests/models.test.js) | Upload ownership & listing isolation active; Share/delete guards pending |
| **G5** | Audit event mutation/deletion & chain head tracking | [AuditEvent.js](server/src/models/AuditEvent.js), [AuditHead.js](server/src/models/AuditHead.js) | [models.test.js](server/src/tests/models.test.js) | Schemas & mutation hooks active; Chain service pending |
