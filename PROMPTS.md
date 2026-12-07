# TrustVault Prompt & Engineering Audit Log

This file records every AI-assisted task completed in the TrustVault repository. Per [AGENTS.md](AGENTS.md), a dated `YYYY-MM-DD` entry **must be appended** at the bottom of this file after every completed coding task.

## Entry Format

```markdown
## YYYY-MM-DD — <Task Title>

- **What Was Asked:** <Summary of user request or prompt>
- **What Was Generated:** <Files created/modified and behavior implemented>
- **Flaws Caught:** <Bugs, security gaps, edge cases, or assumptions caught — or "None observed">
- **How It Was Fixed:** <Concrete edits, guards, or tests applied — or "N/A">
- **Commit:** `[COMMIT_HASH]`
```

---

## Log Entries

## 2026-12-07 — Repository Initialization

- **What Was Asked:** Initialize the TrustVault repository in the project root with five files: `AGENTS.md` (permanent instructions requiring updates to `README.md`, `THREATS.md`, and `PROMPTS.md` after every coding task), `README.md` (starter overview for TrustVault as a MERN + Cloudflare R2 secure document-sharing platform), `THREATS.md` (structured sections for G1 Unauthorized Access, G2 Immediate Revocation, G3 Permission Enforcement, G4 Owner-Only Controls, and G5 Tamper-Evident Audit Trail), `PROMPTS.md` (header and first initialization entry), and `.gitignore` (ignoring `.env`, `.env.*`, `node_modules/`, `dist/`, `build/`, and `.DS_Store`).
- **What Was Generated:** Created `AGENTS.md` and updated `README.md`, `THREATS.md`, `PROMPTS.md`, and `.gitignore` in the repository root with MERN + Cloudflare R2 project context, structured G1–G5 threat sections, end-of-task agent documentation rules, and baseline gitignore patterns.
- **Flaws Caught:** An earlier initialization pass created only four files without `AGENTS.md`, used generic placeholders instead of the MERN + Cloudflare R2 architecture and concrete G1–G5 guarantee titles, used newest-first ordering instead of append-at-bottom logging, and included extra unrequested `.gitignore` entries.
- **How It Was Fixed:** Added `AGENTS.md` with explicit end-of-task update rules for `README.md`, `THREATS.md`, and `PROMPTS.md`; populated `README.md` with the MERN + Cloudflare R2 starter overview; updated `THREATS.md` with dedicated G1–G5 threat scenarios, planned mitigations, and pending test sections; standardized `PROMPTS.md` to append chronological entries with `[COMMIT_HASH]` placeholders; and scoped `.gitignore` cleanly to the specified exclusions.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-07 — Backend Scaffold, Models, and Authentication

- **What Was Asked:** Read `PRD.md` Sections 6.4, 7, and 8 and scaffold the `server/` Node.js + Express backend with Mongoose models (`User`, `Session`, `Document`, `Share`, `AuditEvent`, `AuditHead`), `/api/auth` routes (`register`, `login`, `logout`, `me`) using bcrypt password hashing and database-backed revocable `Session` records in `HttpOnly`, `SameSite=Lax` cookies, active `Session` and `User` verification on every protected request, immediate login for newly registered users without email SMTP blocking, protection against public registration assigning `accountRole: 'admin'`, rate limiting on `/api/auth/login`, centralized error handling that never leaks stack traces or secrets, `server/.env.example`, and documentation updates to `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **What Was Generated:** Created `server/package.json`, `server/.env.example`, `server/src/config/{database.js,environment.js,storage.js}`, `server/src/models/{User.js,Session.js,Document.js,Share.js,AuditEvent.js,AuditHead.js}`, `server/src/utils/{errors.js,token.js}`, `server/src/middleware/{authenticate.js,rateLimit.js,errorHandler.js}`, `server/src/services/auth.service.js`, `server/src/controllers/auth.controller.js`, `server/src/routes/auth.routes.js`, `server/src/app.js`, `server/src/server.js`, and test suites `server/src/tests/{models.test.js,auth.test.js}`; updated `.gitignore`, `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** (1) `.gitignore`'s `.env.*` pattern would also have ignored `.env.example` in Git; (2) `Share.js` initially declared a redundant non-partial `{ documentId: 1, recipientId: 1 }` index alongside its partial unique index, triggering a Mongoose duplicate index warning during tests; (3) trailing slashes in `CLIENT_URL` could cause exact `Origin` header mismatches in CORS validation.
- **How It Was Fixed:** (1) Added `!.env.example` to `.gitignore` and verified ignore matching with `git check-ignore`; (2) removed the duplicate non-partial index in `server/src/models/Share.js` while keeping the partial unique active index; (3) trimmed trailing slashes from `allowedOrigins` in `server/src/config/environment.js`; ran `npm test` in `server/` and verified all 15 tests across `models.test.js` (6) and `auth.test.js` (9) pass with zero warnings.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-07 — Private Document Upload, File Validation, R2 Storage, and Listing

- **What Was Asked:** Read `PRD.md` Sections 4.3, 4.4, and 9 and implement private document upload and listing in `server/`: `storage.service.js` using `@aws-sdk/client-s3` for private Cloudflare R2 (no public ACLs, no `getSignedUrl`), `fileValidation.js` using `multer` memory storage (`10 MB` max) and `file-type` (plus safe UTF-8 checks for `.txt`) validating the 12-extension allowlist, MIME, magic bytes, non-empty size, and safe normalized filename; `document.service.js`, `document.controller.js`, and `document.routes.js` mounted at `/api/documents` protected by `authenticate` (`POST /api/documents` with UUID `storageKey`, SHA-256 checksum, private R2 upload, MongoDB save, compensating R2 delete on DB failure; `GET /api/documents/owned` excluding `storageKey`; `GET /api/documents/shared` returning active shares with `permission`); Vitest + Supertest tests in `server/src/tests/documents.test.js`; and documentation updates to `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **What Was Generated:** Added `@aws-sdk/client-s3`, `multer`, and `file-type` to `server/package.json`; created `server/src/services/storage.service.js`, `server/src/utils/fileValidation.js`, `server/src/services/document.service.js`, `server/src/controllers/document.controller.js`, `server/src/routes/document.routes.js`, and `server/src/tests/documents.test.js`; updated `server/src/utils/errors.js`, `server/src/middleware/errorHandler.js`, `server/src/models/Document.js`, `server/src/app.js`, `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** (1) Probing `file-type` revealed that a plain `.zip` buffer and synthetic OOXML ZIP without valid `[Content_Types].xml` `main+xml` entries both report `zip` rather than `docx`, requiring strict `docx`/`xlsx`/`pptx` magic checks so plain `.zip` files cannot spoof OOXML extensions, and PNG buffers require full `IHDR` headers (`>= 24` bytes) for detection; (2) Supertest's `.attach()` strips path prefixes from `filename` before sending multipart headers, so HTTP tests with `..\\..\\evil.pdf` normalized to `evil.pdf` before hitting `normalizeSafeFilename`.
- **How It Was Fixed:** (1) Mapped OOXML extensions strictly to `docx`/`xlsx`/`pptx` in `ALLOWED_FILE_TYPES` and verified both valid OOXML `[Content_Types].xml` acceptance (`201`) and plain-ZIP-as-DOCX rejection (`415`); (2) added direct unit assertions against `normalizeSafeFilename` for path traversal (`../`, `..\\`) and NUL bytes alongside an HTTP dot-only (`.pdf`) filename rejection (`400`); verified all 22 tests pass across 3 test files and confirmed zero `getSignedUrl` or `@aws-sdk/s3-request-presigner` usage in `server/`.
- **Commit:** `4465d14`


## 2026-12-07 — Authorization Engine, User Search, Streaming Access, Sharing, and Immediate Revocation (G1–G4)

- **What Was Asked:** Read `PRD.md` Sections 10, 11, 13.2, 13.3, and 13.4 and implement the core server-side authorization engine, sharing, and immediate revocation in `server/` (G1–G4): `permission.service.js` (`authorizeDocumentAccess`) and `authorizeDocument.js` checking live MongoDB state on every request; `GET /api/users/search?q=` (verified users only, minimal fields, excluding self/disabled); document access & soft-deletion endpoints (`GET /api/documents/:id`, `GET /api/documents/:id/preview` streaming supported formats inline with `nosniff` and restricted-preview response for unsupported Office files without downloading raw bytes, `GET /api/documents/:id/download` requiring owner or `download` permission, `DELETE /api/documents/:id` owner-only soft delete); sharing endpoints under `/api/documents/:id/shares` (`POST`, `GET`, `PATCH /:shareId`, `DELETE /:shareId` verifying ownership and `share.documentId.equals(document._id)`); Vitest + Supertest security tests in `server/src/tests/authorization.test.js`; and documentation updates to `README.md`, `THREATS.md`, and `PROMPTS.md` (plus filling commit `4465d14` for the previous entry).
- **What Was Generated:** Created `server/src/services/permission.service.js`, `server/src/middleware/authorizeDocument.js`, `server/src/middleware/requireVerified.js`, `server/src/services/user.service.js`, `server/src/controllers/user.controller.js`, `server/src/routes/user.routes.js`, `server/src/services/share.service.js`, `server/src/controllers/share.controller.js`, `server/src/routes/share.routes.js`, and `server/src/tests/authorization.test.js`; updated `server/src/services/storage.service.js` (`getObjectStream`), `server/src/services/document.service.js`, `server/src/controllers/document.controller.js`, `server/src/routes/document.routes.js`, `server/src/app.js`, `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** (1) Under mocked Mongoose queries without a live DB connection, calling `document.save()` and `share.save()` on Mongoose document instances would attempt to hit unmocked collection operations unless `Document.prototype.save` and `Share.prototype.save` are also spied in tests; (2) building `Content-Disposition` headers directly from non-ASCII filenames (such as UTF-8 `.txt` filenames) can raise invalid HTTP header character errors unless ASCII-sanitized alongside RFC 5987 `filename*=UTF-8''` encoding; (3) `resolveRecipient` in `share.service.js` needed to ignore empty-string `recipientId: ""` when callers supply an email/username identifier.
- **How It Was Fixed:** (1) Stubbed `Document.prototype.save` and `Share.prototype.save` in the `authorization.test.js` in-memory test harness; (2) implemented `buildContentDisposition` in `document.controller.js` with ASCII-safe fallback plus RFC 5987 `filename*=UTF-8''` encoding; (3) guarded `payload.recipientId !== ""` in `share.service.js`; ran the full Vitest suite (`27` tests passing across `4` test files) and re-verified zero `getSignedUrl` usage.
- **Commit:** `[COMMIT_HASH]`
