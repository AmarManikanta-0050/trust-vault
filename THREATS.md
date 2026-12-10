# TrustVault Threat Model & Security Guarantees

This document defines the threat model, trust boundaries, and core security guarantees (**G1–G5**) for **TrustVault** (MERN + MongoDB GridFS secure document-sharing platform). Per [AGENTS.md](AGENTS.md), threat scenarios, code mitigations, and test evidence below stay synchronized with implemented code.

---

## 1. System Scope, Assets & Trust Boundaries

### 1.1 Protected Assets
- **Document Binary Chunks (MongoDB GridFS `trustvault_files`):** Stored files that must never be publicly accessible or downloadable without valid authorization.
- **Document Metadata & ACLs (MongoDB):** Ownership records (`Document`), share grants (`Share`), permission levels, and revocation state.
- **Authentication & Signing Secrets:** Password hashes (`User.passwordHash`), refresh token hashes (`Session.refreshTokenHash`), JWT signing secret (`JWT_ACCESS_SECRET`), and MongoDB URI (`MONGODB_URI`).
- **Audit Log Chain (MongoDB):** Append-only `AuditEvent` records and `AuditHead` chain state.

### 1.2 Trust Boundaries
- **Untrusted:** Browser client / React UI, incoming HTTP requests, cookies, query/body parameters, document filenames/uploads, and external callers.
- **Trusted (Server-Enforced):** Express/Node API middleware and services (`server/src/`), MongoDB persistence layer, and private `GridFSBucket` (`trustvault_files`) streaming.
- **Security Principle:** Client UI controls are purely UX; **all** guarantees (`G1`–`G5`) are enforced server-side and fail closed.

---

## 2. Guarantees Overview

| ID | Guarantee | Core Security Objective | Implementation Status |
| :--- | :--- | :--- | :--- |
| **G1** | **Unauthorized Access** | Block all unauthenticated or unauthorized access to API endpoints, metadata, and GridFS chunks | Active (Auth, live permission engine, private GridFS upload/streaming, and IDOR blocks implemented) |
| **G2** | **Immediate Revocation** | Ensure revoked sessions and share access take effect immediately with no stale access window | Active (DB session revocation, live share revocation `DELETE /shares/:shareId`, and soft delete implemented) |
| **G3** | **Permission Enforcement** | Enforce exact granted roles and permission levels server-side on every action | Active (`authorizeDocumentAccess`, registration role lock, `view` vs `download`, restricted Office preview implemented) |
| **G4** | **Owner-Only Controls** | Restrict sharing, permission updates, revocation, and deletion strictly to document owners | Active (`authorizeDocument("owner")`, share-to-document binding, and owner-only soft delete implemented) |
| **G5** | **Tamper-Evident Audit Trail** | Record security events in an append-only, tamper-detectable audit log | Active (Canonical SHA-256 hash chain, atomic transactions, read-only audit/admin APIs, and `verifyAuditChain()` implemented) |

---

## 3. Security Guarantees (G1–G5)

### G1 — Unauthorized Access

- **Guarantee Statement:**  
  No unauthenticated user, disabled account, forged/expired session, or unauthorized principal may access protected API routes, read document metadata/contents, obtain direct MongoDB GridFS binary access, or extract secrets via error responses.
- **Threat Scenarios:**
  - Direct API requests without an auth cookie or with an expired, forged, or malformed JWT.
  - Password brute-force / credential-stuffing attacks against `POST /api/auth/login`.
  - Account enumeration via differing error responses or timing on invalid login identifiers.
  - Disabled users (`accountStatus: "disabled"`) attempting to log in or call protected endpoints.
  - Accidental exposure of stack traces, `MONGODB_URI`, `JWT_ACCESS_SECRET`, or `passwordHash` in API responses or Git commits.
  - Direct access attempts against GridFS object keys/bucket files (guessing object paths, abusing `storageKey` leaks, or direct binary URLs) and unauthorized listing/access to unshared documents.
  - Malicious file uploads: executables or binaries disguised with spoofed extensions/MIME headers, oversized (`>10 MB`) payloads, empty files, or path-traversal filenames.
- **Code Mitigations:**
  - [authenticate.js](server/src/middleware/authenticate.js) & [requireVerified.js](server/src/middleware/requireVerified.js): Extracts `resolveSessionContext` to verify HS256 JWT signature/expiry via [token.js](server/src/utils/token.js) and query MongoDB for both an active, unexpired `Session` and an `active` `User`; `authenticate` rejects missing/malformed cookies (`401`), logs `ACCESS_DENIED`, and guards `/api/auth/me` plus all document/share/user/audit/admin routes, while `GET /api/auth/session` clears stale cookies and returns `{ authenticated: false, user: null }` without leaking user state, and `requireVerified` enforces `accountStatus === "active"`.
  - [permission.service.js](server/src/services/permission.service.js) & [authorizeDocument.js](server/src/middleware/authorizeDocument.js): Enforces live MongoDB checks on every `/api/documents/:id*` and `/api/documents/:id/shares*` call, rejecting disabled users (`403 ACCOUNT_DISABLED`), invalid IDs (`400`), missing or soft-deleted documents (`404`), and unshared non-owner IDOR attempts (`403`).
  - [user.service.js](server/src/services/user.service.js) & [user.routes.js](server/src/routes/user.routes.js): `GET /api/users/search` escapes regex metacharacters, excludes self and disabled accounts (`accountStatus !== "active"`), and returns minimal `{ _id, fullName, username, email }`.
  - [auth.service.js](server/src/services/auth.service.js) & [auth.controller.js](server/src/controllers/auth.controller.js): Uses `bcrypt` password hashing, performs dummy `bcrypt.compare` on missing accounts with uniform `"Invalid email or password"` error (`401`), blocks disabled accounts (`403`), and issues JWTs solely inside `HttpOnly` cookies (`tv_access_token`; first-party `SameSite=Lax` via same-origin Vite/Vercel proxy or `SameSite=None; Secure` for cross-origin deployments).
  - [storage.service.js](server/src/services/storage.service.js) & [document.controller.js](server/src/controllers/document.controller.js): Stores and streams encrypted-at-rest binary chunks inside the private MongoDB `GridFSBucket` (`trustvault_files` by default via `uploadPrivateObject`, `getPrivateObjectStream`, and `deletePrivateObject`), streams bytes exclusively through authenticated Express responses with `X-Content-Type-Options: nosniff` and `Cache-Control: no-store, private`, never exposes direct file URLs or presigned links, and fails closed with `503` when MongoDB `db` or GridFS operations are unavailable.
  - [fileValidation.js](server/src/utils/fileValidation.js): Enforces `10 MB` limit in `multer.memoryStorage()`, 12-extension allowlist, declared MIME allowlist, `file-type` magic-byte verification (plus strict UTF-8 / control-char validation for `.txt`), non-empty checks, and safe filename normalization.
  - [document.service.js](server/src/services/document.service.js) & [Document.js](server/src/models/Document.js): Uses server-generated UUID `storageKey` (`docs/<ownerId>/<uuid>.<ext>`), computes SHA-256 `checksum`, strips `storageKey` from API DTOs and `toJSON`, isolates `GET /api/documents/owned` and `GET /api/documents/shared` to `req.user._id`, and executes compensating GridFS deletion (`deletePrivateObject`) on DB save failure.
  - [rateLimit.js](server/src/middleware/rateLimit.js): Rate limits `POST /api/auth/login` (`429 RATE_LIMITED`).
  - [User.js](server/src/models/User.js) & [Session.js](server/src/models/Session.js): Mark `passwordHash`, `verificationTokenHash`, `verificationExpiresAt`, and `refreshTokenHash` as `select: false` and strip them in `toJSON`.
  - [errorHandler.js](server/src/middleware/errorHandler.js), [environment.js](server/src/config/environment.js), [storage.js](server/src/config/storage.js), [app.js](server/src/app.js), and [.gitignore](.gitignore): Fail closed when `MONGODB_URI` or `JWT_ACCESS_SECRET` are missing or when `COOKIE_SAME_SITE` is invalid (enforcing `COOKIE_SECURE=true` whenever `SameSite=None`), enforce strict exact-origin allowlisted CORS (`DEFAULT_ALLOWED_ORIGINS` + normalized `CLIENT_URL`, rejecting wildcards `*` and unlisted origins `403 CORS_FORBIDDEN`) with `helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })`, normalize Multer `LIMIT_FILE_SIZE` (`413`), scrub stack traces and secrets from HTTP error payloads, and ignore `.env` / `.env.*` while tracking `server/.env.example`.
- **Test Cases:**
  - [authorization.test.js](server/src/tests/authorization.test.js): Verifies unauthenticated (`401`), disabled (`403 ACCOUNT_DISABLED`), and unshared IDOR (`403 FORBIDDEN`) rejections across metadata/preview/download without streaming GridFS chunks, confirms newly registered and legacy active accounts are never blocked by `EMAIL_NOT_VERIFIED`, and tests active minimal user search and invalid/missing `documentId` handling (`400`/`404`).
  - [auth.test.js](server/src/tests/auth.test.js): Verifies missing/forged/orphan JWT rejection (`401`), disabled user rejection at login and `/api/auth/me` (`403`), non-leaking `/api/auth/session` status checks (guest/forged/revoked vs authenticated), uniform unknown-user failure (`401`), login rate limiting (`429`), zero stack/secret leakage in `500`/`400`/`404` responses, fail-closed startup/storage `MONGODB_URI` and `COOKIE_SAME_SITE` checks, `HttpOnly; SameSite=Lax` local cookie attributes, `HttpOnly; Secure; SameSite=None` + `Cross-Origin-Resource-Policy: cross-origin` in production, and normalized Vercel/local CORS acceptance vs unlisted-origin `403` rejection.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies unauthenticated `/api/documents` rejection (`401`), private GridFS upload with UUID `storageKey` (no `storageKey` leaked in response), `>10 MB` rejection (`413`), spoofed executable/PNG/ZIP/invalid-UTF-8 rejections (`415`), empty/dot-only/traversal filename rejections (`400`), compensating GridFS deletion rollback on MongoDB save failure, direct `storage.service.js` failure (`503` when disconnected) and upload/stream/delete checks, and private-by-default isolation between users.
  - [models.test.js](server/src/tests/models.test.js): Verifies hidden secret fields (`select: false` and `toJSON` stripping) and unique indexes on `User`.
  - _Coverage gap:_ Tests currently use mocked Mongoose model queries and an in-memory `GridFSBucket` test double rather than a live MongoDB Atlas cluster.

---

### G2 — Immediate Revocation

- **Guarantee Statement:**  
  Once a session is logged out/revoked or a document owner revokes a recipient's share grant, all subsequent requests using that session or share fail immediately.
- **Threat Scenarios:**
  - Attacker or stale client replays a previously captured JWT auth cookie after the user calls `POST /api/auth/logout`.
  - Attacker continues calling protected routes after their `Session` expires or is marked `revoked` in MongoDB.
  - Recipient continues accessing a document via cached JWT claims or old URLs after `DELETE /api/documents/:id/shares/:shareId` or `DELETE /api/documents/:id`.
- **Code Mitigations:**
  - [auth.service.js](server/src/services/auth.service.js) (`logoutSession`) & [auth.controller.js](server/src/controllers/auth.controller.js) (`logout`): Marks `Session.status = "revoked"` with `revokedAt` in MongoDB and clears the `tv_access_token` cookie.
  - [authenticate.js](server/src/middleware/authenticate.js): Checks live `Session` state (`status === "active"`, `revokedAt === null`, `expiresAt > now`, matching `userId`) in MongoDB on every protected request so JWTs cannot outlive DB revocation.
  - [permission.service.js](server/src/services/permission.service.js) & [authorizeDocument.js](server/src/middleware/authorizeDocument.js): Queries live MongoDB `Document` (`status === "active"`) and `Share` (`status === "active"`) on every request without caching permissions.
  - [share.service.js](server/src/services/share.service.js), [document.service.js](server/src/services/document.service.js), & [Share.js](server/src/models/Share.js): `DELETE /api/documents/:id/shares/:shareId` immediately sets `status: "revoked"` and `revokedAt: new Date()`, `DELETE /api/documents/:id` sets `status: "deleted"` and `deletedAt`, and `GET /api/documents/shared` excludes revoked shares and deleted documents.
- **Test Cases:**
  - [authorization.test.js](server/src/tests/authorization.test.js): Verifies `DELETE /api/documents/:id/shares/:shareId` immediately blocks `GET /:id`, `GET /:id/preview`, and `GET /:id/download` (`403`) on the next request with the same active cookie without opening GridFS streams; verifies `DELETE /api/documents/:id` immediately blocks owner and recipients (`404`); verifies updating a revoked share is rejected (`400 SHARE_REVOKED`).
  - [auth.test.js](server/src/tests/auth.test.js): Verifies `POST /api/auth/logout` sets DB `Session.status = "revoked"` and replaying the exact captured cookie on `GET /api/auth/me` returns `401`; verifies expired DB `Session` returns `401` even with an unexpired JWT.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies revoked `Share` records and soft-deleted documents are excluded from `GET /api/documents/shared`.
  - [models.test.js](server/src/tests/models.test.js): Verifies `Share` revocation fields and partial unique active index definition.
  - _Honest scope & UI synchronization:_ [SharedWithMePage.jsx](client/src/pages/SharedWithMePage.jsx) refreshes active grants via 5s visible-tab polling and window-focus checks, and immediately removes documents while alerting `'Access to this document was revoked by the owner.'` on `403`/`404` responses from [PreviewModal.jsx](client/src/components/PreviewModal.jsx) or downloads (alongside disabling in-flight share buttons and refreshing `GET /shares` in [ShareModal.jsx](client/src/components/ShareModal.jsx)). Revoking a share or soft-deleting a file blocks all future server access immediately, but cannot delete or recall copies previously downloaded earlier by an authorized recipient (disclosed explicitly in [ShareModal.jsx](client/src/components/ShareModal.jsx) and [MyDocumentsPage.jsx](client/src/pages/MyDocumentsPage.jsx)).

---

### G3 — Permission Enforcement

- **Guarantee Statement:**  
  Authenticated principals may hold only server-assigned roles (`accountRole`) and perform only operations allowed by their active permission tier (`view` vs. `download` or owner access), enforced strictly on the backend.
- **Threat Scenarios:**
  - Public registration mass-assignment attack passing `accountRole: "admin"` or `accountStatus: "disabled"` in `POST /api/auth/register`.
  - Vertical/horizontal privilege escalation where a `view`-only recipient calls `GET /api/documents/:id/download` or a share management endpoint directly, or attempts to download an unpreviewable Office file via `/preview`.
  - Parameter tampering (`role`, `permission`, `ownerId`) in registration, share, or document mutations.
- **Code Mitigations:**
  - [permission.service.js](server/src/services/permission.service.js) & [authorizeDocument.js](server/src/middleware/authorizeDocument.js): Enforces `authorizeDocument("metadata" | "preview" | "download" | "owner")`; allows `preview` for `view` or `download` grants while strictly requiring `permission === "download"` (or owner) for `/download`.
  - [document.service.js](server/src/services/document.service.js) & [document.controller.js](server/src/controllers/document.controller.js): Streams `pdf`, `png`, `jpg`, `jpeg`, `webp`, and `txt` with `Content-Disposition: inline` and `X-Content-Type-Options: nosniff`; returns a restricted-preview response for unsupported Office formats (`doc`, `docx`, `xls`, `xlsx`, `ppt`, `pptx`) without reading raw bytes from GridFS; enforces `Content-Disposition: attachment` on `/download`.
  - [auth.service.js](server/src/services/auth.service.js) (`registerUser`): Explicitly allowlists `{ fullName, username, email, password }` and hardcodes `accountRole: "user"`, `emailVerified: true`, and `accountStatus: "active"`, ignoring any client-supplied privilege or status fields.
  - [document.service.js](server/src/services/document.service.js) (`listSharedDocuments`): Returns the server-stored `permission` (`"view"` or `"download"`) from active MongoDB `Share` records.
  - [User.js](server/src/models/User.js) & [Share.js](server/src/models/Share.js): Enforce strict Mongoose enums (`accountRole: ["user", "admin"]`, `permission: ["view", "download"]`).
- **Test Cases:**
  - [authorization.test.js](server/src/tests/authorization.test.js): Verifies `view`-only recipient can preview supported PDF/TXT (`Content-Disposition: inline`, `nosniff`), receives restricted-preview response for `.docx` without touching GridFS, is blocked (`403`) on `GET /api/documents/:id/download`, gains download access after owner `PATCH` upgrade to `"download"`, and loses download access immediately (`403`) after owner downgrades back to `"view"`.
  - [auth.test.js](server/src/tests/auth.test.js): Verifies `POST /api/auth/register` with injected `accountRole: "admin"` and `accountStatus: "disabled"` persists and returns `accountRole: "user"`, `emailVerified: true`, and `accountStatus: "active"`.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies `GET /api/documents/shared` returns the recipient's active share `permission` (`"view"`).
  - [models.test.js](server/src/tests/models.test.js): Verifies `Share` rejects unrecognized permissions (`"admin"`).
  - _Honest scope & UI disclosure:_ `view`-only permissions block raw server downloads (`403`) and skip unsupported Office previews, but browser-rendered previews cannot stop screenshots, display photography, or copying visible content on the recipient's device (disclosed explicitly in [ShareModal.jsx](client/src/components/ShareModal.jsx), [PreviewModal.jsx](client/src/components/PreviewModal.jsx), and [SharedWithMePage.jsx](client/src/pages/SharedWithMePage.jsx)).

---

### G4 — Owner-Only Controls

- **Guarantee Statement:**  
  Only the verified owner of a document may share it, modify recipient permissions, revoke access, or soft-delete the document and govern its GridFS object lifecycle.
- **Threat Scenarios:**
  - Non-owner recipient attempts to share another user's document, elevate permissions, revoke shares, or delete the document.
  - Client supplies or attempts to overwrite `document.ownerId` during creation or updates.
  - Cross-document `shareId` tampering (`PATCH` or `DELETE` using a `shareId` belonging to another document).
- **Code Mitigations:**
  - [authorizeDocument.js](server/src/middleware/authorizeDocument.js), [permission.service.js](server/src/services/permission.service.js), [share.routes.js](server/src/routes/share.routes.js), & [document.routes.js](server/src/routes/document.routes.js): Applies `authorizeDocument("owner")` (requiring `document.ownerId.equals(req.user._id)`) to `DELETE /api/documents/:id` and all `/api/documents/:id/shares*` routes.
  - [share.service.js](server/src/services/share.service.js): Derives `ownerId` from `document.ownerId`, verifies `share.documentId.equals(document._id)` on `PATCH /:shareId` and `DELETE /:shareId`, rejects self-sharing (`400`), rejects disabled recipients (`400 INVALID_RECIPIENT`), and blocks duplicate active shares (`409`).
  - [Document.js](server/src/models/Document.js) & [document.service.js](server/src/services/document.service.js): Marks `ownerId` as `required: true, immutable: true` at the schema level and derives `ownerId` strictly from authenticated `req.user._id` on upload (never from `req.body`).
  - [Share.js](server/src/models/Share.js): Models explicit `ownerId`, `documentId`, and `recipientId` references and indexes `{ ownerId, documentId }`.
- **Test Cases:**
  - [authorization.test.js](server/src/tests/authorization.test.js): Verifies non-owners (including active `download` recipients and third-party users) receive `403` on `POST/GET/PATCH/DELETE /shares` and `DELETE /documents/:id` leaving document state intact, verifies cross-document `shareId` operations return `404` without altering the target share, and verifies self-share, duplicate-share, and invalid-recipient rejections.
  - [documents.test.js](server/src/tests/documents.test.js): Verifies uploaded documents bind `ownerId` to the authenticated uploader (`req.user.id`) and `GET /api/documents/owned` isolates results to the owner.
  - [models.test.js](server/src/tests/models.test.js): Verifies `Document.schema.path("ownerId").options.immutable === true`.

---

### G5 — Tamper-Evident Audit Trail

- **Guarantee Statement:**  
  Every security-relevant action is recorded in an append-only, hash-chained audit trail (`AuditEvent` + `AuditHead`) where retroactive modification, insertion, or deletion is prevented at the API layer and detectable via cryptographic verification, and administrators cannot silently read content or act without an audited reason.
- **Threat Scenarios:**
  - Application query, user, or admin endpoint attempts to edit or delete existing `AuditEvent` documents (`PUT`/`PATCH`/`DELETE`) to cover unauthorized access.
  - Retroactive out-of-band DB alteration, reordering, or deletion of `AuditEvent` records or `AuditHead` state.
  - Sequence collisions or non-deterministic ordering/JSON serialization across concurrent audit writes.
  - Secret leakage (passwords, cookies, JWTs) inside `AuditEvent.metadata`.
  - Admin privilege abuse: unlogged admin actions, missing justification reasons, or admins reading confidential document contents via `/preview` or `/download`.
- **Code Mitigations:**
  - [auditHash.js](server/src/utils/auditHash.js): Implements deterministic canonical JSON serialization (sorted object keys, ISO timestamps, Mongoose `.toObject()` normalization) computing `H(n) = SHA256(H(n-1) + canonicalEvent)` from `GENESIS_HASH` (`0` × 64) and redacting sensitive metadata keys (`password`, `secret`, `token`, `cookie`, `jwt`, `authorization`).
  - [audit.service.js](server/src/services/audit.service.js): Allocates strictly sequential `sequence` numbers and links `previousHash` atomically with `AuditHead` (`_id: "main-audit-chain"`) via MongoDB transactions (`runWithAuditTransaction`) with serialized fallback for standalone/mocked tests; provides `verifyAuditChain()` walking every event in sequence order, verifying linkage, recalculating hashes, and validating `AuditHead`.
  - Wired across [auth.service.js](server/src/services/auth.service.js), [document.service.js](server/src/services/document.service.js), [document.controller.js](server/src/controllers/document.controller.js), [share.service.js](server/src/services/share.service.js), [authenticate.js](server/src/middleware/authenticate.js), [authorizeDocument.js](server/src/middleware/authorizeDocument.js), [requireAdmin.js](server/src/middleware/requireAdmin.js), and [admin.service.js](server/src/services/admin.service.js) for registration, login, failed login (`failure`), logout, upload, share, permission change, preview, download, revoke, soft delete, denied unauthorized access (`denied`), and admin actions.
  - [audit.routes.js](server/src/routes/audit.routes.js), [audit.controller.js](server/src/controllers/audit.controller.js), [admin.routes.js](server/src/routes/admin.routes.js), & [admin.controller.js](server/src/controllers/admin.controller.js): Expose read-only `GET /api/audit/my-documents`, owner-checked `GET /api/audit/documents/:id`, `GET /api/admin/audit`, and `GET /api/admin/audit/verify` with zero `PUT`, `PATCH`, or `DELETE` routes; enforce mandatory non-empty `reason` on `POST /api/admin/documents/:id/{share,revoke,delete}`, revoke active sessions when disabling accounts, and keep document `/preview` and `/download` denied for non-owner admins.
  - [AuditEvent.js](server/src/models/AuditEvent.js) & [AuditHead.js](server/src/models/AuditHead.js): Enforce field immutability, unique `eventId`/`sequence` indexes, and Mongoose pre-hooks blocking `update*`/`delete*` queries.
  - [seedAdmin.js](server/src/scripts/seedAdmin.js): Provisions or promotes admin accounts solely via CLI environment variables (`ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`), auditing provisioning events.
- **Test Cases:**
  - [audit.test.js](server/src/tests/audit.test.js): Verifies canonical hashing & metadata redaction, 1-to-1 event logging and hash linkage across all auth/document/share/denied/admin actions, owner-only `/api/audit` filtering & denial logging, absence of `PUT`/`PATCH`/`DELETE` audit routes (`404`), admin denial for non-admins (`403`), admin restriction from document `/preview` and `/download` (`403`), mandatory `reason` enforcement (`400 REASON_REQUIRED`), session revocation upon disabling an account, `seedAdminFromEnv`, upload GridFS rollback if `AuditEvent.create` fails, and `verifyAuditChain()` detection of altered fields, swapped `sequence` order, deleted middle records, and deleted tail records.
  - [models.test.js](server/src/tests/models.test.js): Verifies `AuditEvent` immutability flags, unique `eventId`/`sequence` indexes, nullable `documentId`/`actorId`, `AuditHead` `_id === "main-audit-chain"`, and rejection of `AuditEvent.updateOne` / `AuditEvent.deleteOne`.
  - _Coverage gap:_ External independently retained audit checkpoint backups/signatures (`PRD Section 12.6`) are not implemented yet.

---

## 4. Threat-to-Guarantee Verification Matrix

| Guarantee | Primary Threat Focus | Code Location(s) | Test Suite(s) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **G1** | Unauthenticated, disabled, IDOR, spoofing, secret/storageKey leak | [authenticate.js](server/src/middleware/authenticate.js), [permission.service.js](server/src/services/permission.service.js), [storage.service.js](server/src/services/storage.service.js), [fileValidation.js](server/src/utils/fileValidation.js), [user.service.js](server/src/services/user.service.js), [errorHandler.js](server/src/middleware/errorHandler.js) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [authorization.test.js](server/src/tests/authorization.test.js), [audit.test.js](server/src/tests/audit.test.js), [e2eScenario.test.js](server/src/tests/e2eScenario.test.js), [models.test.js](server/src/tests/models.test.js) | Active (39/39 mocked tests passing; `client/` UI non-authoritative) |
| **G2** | Stale JWT/cookie replay after logout, disable, share revocation, or soft deletion | [authenticate.js](server/src/middleware/authenticate.js), [admin.service.js](server/src/services/admin.service.js), [permission.service.js](server/src/services/permission.service.js), [share.service.js](server/src/services/share.service.js), [document.service.js](server/src/services/document.service.js) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [authorization.test.js](server/src/tests/authorization.test.js), [audit.test.js](server/src/tests/audit.test.js), [e2eScenario.test.js](server/src/tests/e2eScenario.test.js), [models.test.js](server/src/tests/models.test.js) | Active (Session, disable, share & soft-delete immediate revocation verified) |
| **G3** | Registration escalation, view-vs-download enforcement, Office preview, admin isolation | [permission.service.js](server/src/services/permission.service.js), [requireAdmin.js](server/src/middleware/requireAdmin.js), [document.controller.js](server/src/controllers/document.controller.js), [auth.service.js](server/src/services/auth.service.js), [SharedWithMePage.jsx](client/src/pages/SharedWithMePage.jsx), [PreviewModal.jsx](client/src/components/PreviewModal.jsx) | [auth.test.js](server/src/tests/auth.test.js), [documents.test.js](server/src/tests/documents.test.js), [authorization.test.js](server/src/tests/authorization.test.js), [audit.test.js](server/src/tests/audit.test.js), [e2eScenario.test.js](server/src/tests/e2eScenario.test.js), [models.test.js](server/src/tests/models.test.js) | Active (`view` vs `download`, Office preview & admin content isolation verified) |
| **G4** | Owner-only sharing/revocation/deletion & cross-document share binding | [authorizeDocument.js](server/src/middleware/authorizeDocument.js), [share.service.js](server/src/services/share.service.js), [document.service.js](server/src/services/document.service.js), [Document.js](server/src/models/Document.js), [Share.js](server/src/models/Share.js) | [documents.test.js](server/src/tests/documents.test.js), [authorization.test.js](server/src/tests/authorization.test.js), [audit.test.js](server/src/tests/audit.test.js), [e2eScenario.test.js](server/src/tests/e2eScenario.test.js), [models.test.js](server/src/tests/models.test.js) | Active (Non-owner `403`, cross-doc `shareId` `404` & owner audit verified) |
| **G5** | Audit hash chain, atomic sequencing, immutability, admin reason & tamper verification | [auditHash.js](server/src/utils/auditHash.js), [audit.service.js](server/src/services/audit.service.js), [audit.routes.js](server/src/routes/audit.routes.js), [admin.routes.js](server/src/routes/admin.routes.js), [AuditEvent.js](server/src/models/AuditEvent.js), [AuditHead.js](server/src/models/AuditHead.js) | [audit.test.js](server/src/tests/audit.test.js), [e2eScenario.test.js](server/src/tests/e2eScenario.test.js), [models.test.js](server/src/tests/models.test.js) | Active (Chain logging, 3-user E2E & tamper detection verified; external checkpoints pending) |
