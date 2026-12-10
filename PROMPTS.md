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
- **Commit:** `f4bf8cf`


## 2026-12-07 — Tamper-Evident Hash-Chained Audit Trail and Administrative Controls (G5)

- **What Was Asked:** Read `PRD.md` Sections 12, 13.5, and 13.6 and implement the tamper-evident hash-chained audit trail and administrative controls in `server/` (Hard Gate G5): `auditHash.js` with deterministic canonical JSON serialization and `H(n) = SHA256(H(n-1) + canonicalEvent)` from a fixed genesis hash; `audit.service.js` atomically updating `AuditEvent` and `AuditHead` (`_id: 'main-audit-chain'`) using MongoDB transactions with standalone/mocked fallback; audit wiring across registration, login, failed login, logout, upload, share, permission change, revoke, preview, download, soft-delete, denied access attempts, and admin actions; `/api/audit/my-documents` and `/api/audit/documents/:id` with zero `PUT`/`PATCH`/`DELETE` audit routes; `requireAdmin.js`, `admin.controller.js`, `admin.routes.js` mounted at `/api/admin` (`GET /users`, `PATCH /users/:id/status` revoking active sessions when disabled, `GET /audit`, `GET /audit/verify`, and reasoned `POST /documents/:id/{share,revoke,delete}` while preserving no automatic admin content access); `server/src/scripts/seedAdmin.js` (`npm run seed:admin`); Vitest + Supertest tests in `server/src/tests/audit.test.js`; and documentation updates to `README.md`, `THREATS.md`, and `PROMPTS.md` (filling `f4bf8cf` for the previous entry).
- **What Was Generated:** Created `server/src/utils/auditHash.js`, `server/src/services/audit.service.js`, `server/src/controllers/audit.controller.js`, `server/src/routes/audit.routes.js`, `server/src/middleware/requireAdmin.js`, `server/src/services/admin.service.js`, `server/src/controllers/admin.controller.js`, `server/src/routes/admin.routes.js`, `server/src/scripts/seedAdmin.js`, and `server/src/tests/audit.test.js`; wired audit events across `auth.service.js`, `auth.controller.js`, `authenticate.js`, `authorizeDocument.js`, `document.service.js`, `document.controller.js`, and `share.service.js`; updated `app.js`, `server/package.json`, `server/.env.example`, existing test harnesses (`auth.test.js`, `documents.test.js`, `authorization.test.js`), `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** (1) `computeAuditEventHash` initially spread Mongoose `AuditEvent` instances via `{ ...event, previousHash }`, which dropped Mongoose prototype getter fields (`timestamp`, `sequence`, `action`) when `verifyAuditChain()` verified hydrated Mongoose documents (`RangeError: Invalid time value`); (2) an initial `DELETE /api/admin/audit/:id` test used a non-admin cookie and hit `requireAdmin` (`403`) rather than reaching the router fallback (`404`) under an admin session; (3) simulating event reordering in an array sorted by `sequence` needed raw `_doc.sequence` tampering to reflect DB-level sequence swapping.
- **How It Was Fixed:** (1) Normalized Mongoose documents with `event.toObject()` inside `buildCanonicalAuditPayload` in `auditHash.js` before canonical serialization; (2) tested `DELETE` and `PATCH` against `/api/admin/audit/:id` using an authenticated admin session (`404`); (3) simulated DB-level `sequence` tampering in `audit.test.js` and verified `verifyAuditChain()` catches altered fields, swapped sequence order, deleted middle records, and deleted tail records; confirmed all `34` tests across `5` test files pass.
- **Commit:** `61f7ae6`


## 2026-12-07 — React SaaS Frontend (client/) and 3-User End-to-End Security Verification

- **What Was Asked:** Read `PRD.md` Sections 6.2, 14, and 17.9 and build the `client/` React + Vite + Tailwind CSS + React Router + Axios (`withCredentials: true`, `baseURL: import.meta.env.VITE_API_BASE_URL || '/api'`) frontend application with Vite `/api` -> `http://localhost:5000` dev proxy and `client/vercel.json` rewrite rule; implement Landing, Register, Login, DashboardLayout + Dashboard, My Documents (dropzone upload with 12 extensions & 10 MB limit, preview modal for PDF/image/text + restricted Office notice, download, soft-delete, Share Management Modal), Shared With Me (owner info, View Only vs Can Download badge, gated download, graceful 403 handling), Audit Trail (filters, sequence, timestamps, actors, SHA-256 hashes), and Admin Console (`user.accountRole === 'admin'` user enable/disable, global audit, Verify Audit Chain Integrity button, reasoned share/revoke/delete with zero preview/download buttons); add a complete 3-user E2E scenario test in `server/src/tests/e2eScenario.test.js` covering Alice, Bob (`view` -> `download` -> `revoked`), Charlie (IDOR attacker), and audit verification; and update `README.md`, `THREATS.md`, and `PROMPTS.md` (filling commit `61f7ae6` for the previous entry).
- **What Was Generated:** Created the `client/` Vite + React + Tailwind CSS app (`client/package.json`, `vite.config.js`, `vercel.json`, `.env.example`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `src/{App.jsx,main.jsx,index.css}`, `src/services/api.js`, `src/utils/formatters.js`, `src/context/AuthContext.jsx`, `src/components/{ProtectedRoute.jsx,PreviewModal.jsx,ShareModal.jsx}`, `src/layouts/DashboardLayout.jsx`, and `src/pages/{LandingPage.jsx,LoginPage.jsx,RegisterPage.jsx,DashboardPage.jsx,MyDocumentsPage.jsx,SharedWithMePage.jsx,AuditTrailPage.jsx,AdminConsolePage.jsx}`); enhanced `server/src/services/document.service.js` (`listSharedDocuments`) to include owner `{ _id, fullName, username, email }`; created `server/src/tests/e2eScenario.test.js`; updated `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** `listSharedDocuments` in `server/src/services/document.service.js` originally returned only `ownerId` as an ID string without owner name/username/email needed by the Shared With Me UI; also previewing/downloading documents via Axios `responseType: "blob"` requires `parseBlobError` to decode JSON `403`/restricted-preview payloads cleanly rather than displaying raw `Blob` objects or navigating away on `403`.
- **How It Was Fixed:** Updated `listSharedDocuments` to resolve owner `{ _id, fullName, username, email }` via `User.findById`, implemented blob-aware JSON parsing in `client/src/services/api.js` and `PreviewModal.jsx` (including safe `<pre>` rendering for text previews and object-URL revocation on cleanup), verified `npm run build` succeeds in `client/`, and verified all `35` tests across `6` test files (including `e2eScenario.test.js`) pass in `server/`.
- **Commit:** `54cb151`


## 2026-12-07 — Migrate Document Binary Storage from Cloudflare R2 to MongoDB GridFS

- **What Was Asked:** Update `server/` so document file storage uses MongoDB GridFS (`mongoose.connection.db` `GridFSBucket`, private bucket `trustvault_files`) on `MONGODB_URI` instead of Cloudflare R2; remove `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_ENDPOINT` from `environment.js`, `storage.js`, and `server/.env.example`; update `storage.service.js` with `uploadPrivateObject`, `getPrivateObjectStream`, and `deletePrivateObject` using `trustvault_files` with no direct file URLs; update affected tests so `npm test` passes 100%; and update `README.md`, `THREATS.md`, and `PROMPTS.md` per `AGENTS.md`.
- **What Was Generated:** Uninstalled `@aws-sdk/client-s3` and updated package description in `server/package.json`; updated `server/src/config/{environment.js,storage.js}`, `server/.env.example`, `server/src/services/storage.service.js` (`GridFSBucket` `trustvault_files` with `uploadPrivateObject`, `getPrivateObjectStream`, `deletePrivateObject`), `server/src/services/document.service.js`, `server/src/controllers/document.controller.js`, `server/src/routes/document.routes.js`, and `server/src/app.js`; replaced S3 mocks with an in-memory `GridFSBucket` test double across `server/src/tests/{documents.test.js,authorization.test.js,audit.test.js,e2eScenario.test.js}` and updated `server/src/tests/auth.test.js`; updated `client/src/pages/{LandingPage.jsx,MyDocumentsPage.jsx}`, `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** `client/src/pages/LandingPage.jsx` and `client/src/pages/MyDocumentsPage.jsx` still displayed stale "Cloudflare R2" copy in user-facing descriptions, and a draft edit in `MyDocumentsPage.jsx` initially placed Markdown backticks inside JSX text (`(`\`trustvault_files\``)`), which would have rendered literal backticks.
- **How It Was Fixed:** Updated `LandingPage.jsx` and `MyDocumentsPage.jsx` copy cleanly to reference private MongoDB GridFS (`trustvault_files`) without literal backticks, verified zero leftover `R2_` or `@aws-sdk` references in `server/`, re-ran `npm test` in `server/` (`36/36` passing across `6` test files), and re-ran `npm run build` in `client/`.
- **Commit:** `e82c745`


## 2026-12-08 — Pre-Deployment Cleanup of README.md and server/.env.example

- **What Was Asked:** Perform a pre-deployment cleanup across `README.md` and `server/.env.example` without changing any working backend or frontend functionality: remove the `Pending Implementation` section from `README.md`, clarify immediate account activation without SMTP blocking under Authentication, ensure `server/.env.example` uses generic placeholders (`mongodb+srv://<username>:<password>@<cluster-url>/trustvault?retryWrites=true&w=majority`) with zero personal database usernames, cluster hosts, or credentials in tracked files, run `npm test` inside `server/`, and update `PROMPTS.md` per `AGENTS.md`.
- **What Was Generated:** Restored/updated `server/.env.example` with generic `MONGODB_URI` placeholders, removed `### Pending Implementation` and refined `/api/auth/register` documentation in `README.md`, filled commit `e82c745` on the previous entry, and appended this entry to `PROMPTS.md`.
- **Flaws Caught:** `server/.env.example` was marked deleted in the git working tree (and its `HEAD` copy at `e82c745` contained a personal Atlas username and cluster host in `MONGODB_URI`). No personal database usernames, cluster hosts, or credentials were present in any other tracked source, config, test, or doc files.
- **How It Was Fixed:** Recreated `server/.env.example` using strictly generic placeholders (`<username>`, `<password>`, `<cluster-url>`), left `server/.env` untouched and ignored by `.gitignore`, verified tracked files across the repository, and re-ran `npm test` inside `server/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Remove Email Verification Requirement Across Backend and Frontend

- **What Was Asked:** Inspect both `client/` and `server/` and completely remove any email verification requirement, UI screen, banner, route check, or pending verification prompt so users can register, log in, search, share, and access documents immediately: ensure `POST /api/auth/register` sets `emailVerified: true` (active immediately), `requireVerified` does not block newly registered users, zero email-verification errors are returned anywhere, `client/src/` removes verification banners/badges/checks and takes newly registered users straight to their active workspace, remove `Pending Implementation` in `README.md`, run `server/` `npm test` and `client/` `npm run build`, and update `PROMPTS.md` / `THREATS.md` per `AGENTS.md`.
- **What Was Generated:** Updated `server/src/models/User.js` (`emailVerified` default `true`), `server/src/services/auth.service.js` (`emailVerified: true` on registration), `server/src/middleware/requireVerified.js`, `server/src/services/{permission.service.js,user.service.js,share.service.js,admin.service.js}` to enforce `accountStatus === "active"` without any `EMAIL_NOT_VERIFIED` or `emailVerified !== true` blockers; updated `client/src/pages/RegisterPage.jsx` to log new signups straight into `/dashboard`; removed verification badges/banners/columns/copy from `client/src/layouts/DashboardLayout.jsx`, `client/src/pages/{DashboardPage.jsx,AdminConsolePage.jsx,LandingPage.jsx}`, and `client/src/components/ShareModal.jsx`; updated `server/src/tests/{models.test.js,auth.test.js,authorization.test.js,audit.test.js,e2eScenario.test.js}`; synchronized `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** Previously, `auth.service.js` set `emailVerified: false` on registration while `requireVerified.js`, `permission.service.js`, `user.service.js`, `share.service.js`, and `admin.service.js` rejected `emailVerified !== true` with `403 EMAIL_NOT_VERIFIED` even though no email-verification endpoints or UI existed; additionally `RegisterPage.jsx` redirected to `/login?registered=1` instead of taking newly registered users straight into `/dashboard`, and `DashboardLayout.jsx` / `DashboardPage.jsx` / `AdminConsolePage.jsx` displayed `Unverified` badges, an amber verification warning banner, and conditional audit fetching on `user?.emailVerified`.
- **How It Was Fixed:** Set `emailVerified: true` on registration and schema default, removed `emailVerified` blockers across middleware/services/user search/sharing while keeping `accountStatus === "active"` enforcement, updated `RegisterPage.jsx` to sign in and route straight to `/dashboard`, removed all verification UI states in `client/src/`, updated all server tests to verify immediate usability + `ACCOUNT_DISABLED` enforcement, and re-verified `server/` tests (`36/36`) and `client/` build.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Redesign Enterprise SaaS Landing Page (client/src/pages/LandingPage.jsx)

- **What Was Asked:** Redesign `client/src/pages/LandingPage.jsx` into a polished modern enterprise SaaS landing page (inspired by Linear, Stripe, and 1Password) without changing routes, auth logic, or API calls: sticky glassmorphic navbar (`Features`, `How It Works`, `Security`, `Sign In`, `Get Started`), balanced 2-column hero with product UI preview card (`Q4_Board_Financials.pdf — Private`, `Maya Lin — View Only`, `David Park — Can Download` + `Revoke` pill, and `Revoked access · 2s ago`), 3-column capabilities grid (`#features`), 3-step workflow strip (`#how-it-works`), bottom CTA banner, and minimal footer, removing all `G1`–`G5` and `MERN + MongoDB GridFS` copy; run `npm run build` inside `client/` and update `PROMPTS.md` per `AGENTS.md`.
- **What Was Generated:** Rewrote `client/src/pages/LandingPage.jsx` preserving `useAuth()` and existing `/login`, `/register`, and `/dashboard` links; updated landing page summary in `README.md`; appended this entry to `PROMPTS.md`.
- **Flaws Caught:** An initial Tailwind utility draft included `shadow-2xs`, which is a Tailwind v4 class unavailable in the project's Tailwind CSS v3.4 setup (`shadow-sm` is the valid v3 equivalent).
- **How It Was Fixed:** Replaced `shadow-2xs` with `shadow-sm`, verified zero `G1`–`G5`, `MERN`, `MongoDB`, or `GridFS` strings remain in `LandingPage.jsx`, and ran `npm run build` inside `client/` to verify clean compilation.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Simplify LandingPage.jsx to Minimal Glassmorphism Entry Screen

- **What Was Asked:** Replace `client/src/pages/LandingPage.jsx` with a clean, responsive, mobile-first, high-contrast frosted-glass entry page strictly focused on entry actions (no marketing fluff, pricing tables, feature grids, placeholders, or email verification notices): `TrustVault` shield emblem, subtitle `'Confidential document sharing with server-enforced access control.'`, `Sign In` (`/login`) and `Create Account` (`/register`) buttons, and automatic redirect to `/dashboard` when authenticated in `AuthContext`.
- **What Was Generated:** Rewrote `client/src/pages/LandingPage.jsx` with a simple frosted-glass centered card (`backdrop-blur-xl`), shield emblem, exact subtitle, `Sign In` / `Create Account` links, `loading` guard, and `<Navigate to="/dashboard" replace />` redirect when `user` is present; updated `README.md` landing page descriptions and appended this entry to `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** Needed to read `loading` alongside `user` from `useAuth()` so authenticated sessions wait gracefully during initial `/auth/me` hydration and redirect directly to `/dashboard` without flashing the login/register card.
- **How It Was Fixed:** Added `if (loading)` and `if (user) return <Navigate to="/dashboard" replace />` in `LandingPage.jsx`, kept all text minimal and free of fluff/verification notices, and verified `npm run build` inside `client/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Remove Header Status Slogan and Dashboard Subtitle Copy

- **What Was Asked:** Remove the two green-circled lines shown in the Dashboard screenshot (`Server-Enforced Session & Access Control` in the top header and `Private vault summary and recent security activity` under the Dashboard welcome heading) because they made the UI look repetitive/boring.
- **What Was Generated:** Removed the top bar status line (`Server-Enforced Session & Access Control`) from `client/src/layouts/DashboardLayout.jsx` and the subtitle line (`Private vault summary and recent security activity`) from `client/src/pages/DashboardPage.jsx`; appended this entry to `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Removed both UI copy blocks cleanly while preserving the mobile navigation button, user email display, and dashboard header layout, then verified `npm run build` inside `client/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Remove Storage Implementation Subtitle From My Documents Page

- **What Was Asked:** Remove the green-circled subtitle line (`Files are private by default and stored in MongoDB GridFS (trustvault_files) with server-generated keys.`) shown under the `My Documents` heading.
- **What Was Generated:** Removed that subtitle paragraph from `client/src/pages/MyDocumentsPage.jsx` and appended this entry to `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Deleted the helper subtitle while keeping the `My Documents` heading and upload/document list untouched, then verified `npm run build` inside `client/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Remove Backend Permission Subtitle From Shared With Me Page

- **What Was Asked:** Remove the green-circled subtitle line (`Permissions are re-checked on the backend for every preview and download.`) shown under the `Shared With Me` heading.
- **What Was Generated:** Removed that subtitle paragraph from `client/src/pages/SharedWithMePage.jsx` and appended this entry to `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Deleted the helper subtitle while keeping the `Shared With Me` heading and active shared documents list intact, then verified `npm run build` inside `client/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Remove Hash-Chain Subtitle From Audit Trail Page

- **What Was Asked:** Remove the green-circled subtitle line (`Append-only SHA-256 hash-chained history for documents you own.`) shown under the `Audit Trail` heading.
- **What Was Generated:** Removed that subtitle paragraph from `client/src/pages/AuditTrailPage.jsx` and appended this entry to `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Deleted the helper subtitle while keeping the `Audit Trail` heading, filter controls, and hash-chained event table intact, then verified `npm run build` inside `client/`.
- **Commit:** `[COMMIT_HASH]`


## 2026-12-08 — Complete UI Redesign to Midnight Obsidian & Emerald Glass Design System

- **What Was Asked:** Redesign the entire `client/` UI across Landing, Login, Register, Dashboard, inner workspace pages, and modals under one cohesive design system (`Midnight Dark & Emerald Glass`, spacious layout without filler subtitles, preserving all routes, auth flows, and backend API integrations).
- **What Was Generated:** Updated `client/index.html` (`Inter` + `JetBrains Mono`, dark root canvas), `client/tailwind.config.js` (`obsidian` palette & font families), `client/src/index.css` (`color-scheme: dark` and shared `.tv-card`, `.tv-input`, `.tv-select` tokens), `client/src/components/ProtectedRoute.jsx`, `client/src/layouts/DashboardLayout.jsx`, `client/src/pages/{LandingPage.jsx,LoginPage.jsx,RegisterPage.jsx,DashboardPage.jsx,MyDocumentsPage.jsx,SharedWithMePage.jsx,AuditTrailPage.jsx,AdminConsolePage.jsx}`, and `client/src/components/{PreviewModal.jsx,ShareModal.jsx}`; updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** Native `<select>` dropdown popups and scrollbars on Windows default to light chrome unless `color-scheme: dark` is set at the `:root` level, and PDF/image document frames inside `PreviewModal` require a light inner surface so transparent or white-canvas documents remain readable against dark obsidian modals.
- **How It Was Fixed:** Set `color-scheme: dark` in `client/src/index.css` alongside reusable dark form/card classes, preserved white document canvas styling for `<iframe>` / `<img>` previews inside the dark glass `PreviewModal`, removed template subtitles across workspace pages, and verified `npm run build` inside `client/`.
- **Commit:** `3fdd5cd`


## 2026-12-09 — Prepare Vercel, Render & MongoDB Atlas Production Deployment Configuration

- **What Was Asked:** Apply deployment-readiness fixes (`COOKIE_SAME_SITE` cross-origin cookie support, `helmet` `Cross-Origin-Resource-Policy`, and Node `>=22.0.0` `engines` pin in `server/package.json`), verify tests and frontend build, update documentation per `AGENTS.md`, commit, and push to GitHub.
- **What Was Generated:** Added `COOKIE_SAME_SITE` validation & defaults (`none` with `COOKIE_SECURE=true` when `NODE_ENV=production`, `lax` in dev/test, failing closed on invalid or insecure `SameSite=None`) in `server/src/config/environment.js`; updated `server/src/utils/token.js` (`getAuthCookieOptions`, `getClearAuthCookieOptions`) to apply `config.cookieSameSite`; updated `helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })` in `server/src/app.js`; pinned `"engines": { "node": ">=22.0.0" }` in `server/package.json`; documented Vercel/Render environment settings in `server/.env.example`, `client/.env.example`, `README.md`, and `THREATS.md`; added cookie policy security test in `server/src/tests/auth.test.js`; appended this entry to `PROMPTS.md`.
- **Flaws Caught:** (1) Hardcoded `SameSite=Lax` cookies in `token.js` would fail cross-site authentication between `.vercel.app` and `.onrender.com`, while routing uploads through Vercel rewrites would enforce a 4.5 MB payload cap; (2) `file-type@22.3.0` requires Node `>=22`, which Render may not select unless pinned in `server/package.json`.
- **How It Was Fixed:** Enabled configurable `COOKIE_SAME_SITE` (defaulting to `none` + `Secure` in production, failing closed if `COOKIE_SECURE=false`) paired with direct Render `VITE_API_BASE_URL` API calls and `Cross-Origin-Resource-Policy: cross-origin` in `helmet`; pinned Node `>=22.0.0` in `server/package.json`; verified `npm test` (`37/37`) and `npm run build` cleanly before committing and pushing to `origin/main`.
- **Commit:** `c0c71c7`


## 2026-12-09 — Fix Cross-Origin CORS Allowlist, Browser Console Errors & Production API Base URL

- **What Was Asked:** Fix CORS origin configuration between `https://trust-vault-tawny.vercel.app/` and `https://trust-vault-80l4.onrender.com`, eliminate browser console and build errors, update docs per `AGENTS.md`, commit, and push to GitHub.
- **What Was Generated:** Normalized `CLIENT_URL` origins and added `DEFAULT_ALLOWED_ORIGINS` (`https://trust-vault-tawny.vercel.app`, `http://localhost:5173`) in `server/src/config/environment.js`; updated `cors` preflight/origin normalization in `server/src/app.js`; extracted `resolveSessionContext` in `server/src/middleware/authenticate.js` and added non-error `GET /api/auth/session` in `server/src/controllers/auth.controller.js` and `server/src/routes/auth.routes.js`; updated `client/src/services/api.js` (`resolveApiBaseUrl()` normalizing `VITE_API_BASE_URL` and defaulting to `https://trust-vault-80l4.onrender.com/api` in production, plus removing manual multipart Content-Type override on `FormData`), `client/src/context/AuthContext.jsx` (using `authApi.session()` with `404` fallback), `client/index.html` (inline SVG favicon), and `client/src/pages/RegisterPage.jsx` (`id`/`htmlFor`/`autoComplete` attributes); added CORS & `/api/auth/session` tests in `server/src/tests/auth.test.js`; updated `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** (1) Unauthenticated initial loads on `LandingPage` called `GET /api/auth/me`, logging HTTP `401 (Unauthorized)` browser console errors and recording false `ACCESS_DENIED` audit events on homepage views; (2) `documentApi.upload` set `"Content-Type": "multipart/form-data"` manually instead of letting Axios attach the multipart boundary automatically; (3) `RegisterPage` lacked `id`/`htmlFor`/`autoComplete` attributes and `client/index.html` lacked a favicon; (4) `environment.js` omitted default trusted origins when `CLIENT_URL` had only one origin (`403` on local `http://localhost:5173` against Render) or failed to normalize incoming CORS origin trailing slashes; (5) refactored `resolveSessionContext` initially passed a third argument to `UnauthorizedError`/`ForbiddenError` before adding `withAuditMeta(err, meta)`.
- **How It Was Fixed:** Applied `withAuditMeta`, `resolveSessionContext` + `/api/auth/session`, `DEFAULT_ALLOWED_ORIGINS` + strict CORS rejection (`403`), `resolveApiBaseUrl()` + clean `FormData` upload, form `id`/`htmlFor`/`autoComplete` + SVG favicon, verified exact case-sensitive imports across `client/src` and `server/src`, ran `npm test` (`39/39` passing across `6` test files) and `npm run build` (`vite build` passing), then committed and pushed to `origin/main`.
- **Commit:** `8cf9e02`


## 2026-12-09 — Eliminate Post-Login "Authentication required" via Same-Origin Vercel API Proxy

- **What Was Asked:** Fix the `"Authentication required"` banner shown immediately on `/dashboard` after login/signup on `https://trust-vault-tawny.vercel.app/`.
- **What Was Generated:** Added `/api/:path*` -> `https://trust-vault-80l4.onrender.com/api/:path*` proxy rewrite in `client/vercel.json`; updated `resolveApiBaseUrl()` in `client/src/services/api.js` so `*.vercel.app` uses same-origin `"/api"` by default (plus `413` error normalization and `trustvault:unauthorized` event dispatch on non-login `401` responses); added `trustvault:unauthorized` listener in `client/src/context/AuthContext.jsx`; commented out `COOKIE_SECURE=false` and `COOKIE_SAME_SITE=lax` defaults in `server/.env.example`; updated `client/.env.example`, `README.md`, `THREATS.md`, and `PROMPTS.md`.
- **Flaws Caught:** Probing live Render headers (`GET /api/auth/session`) showed Render issuing `Set-Cookie: tv_access_token=...; HttpOnly; Secure; SameSite=Lax` (from `COOKIE_SAME_SITE=lax` in Render environment), causing browsers to drop the cookie on cross-site `vercel.app` -> `onrender.com` API calls immediately after `/auth/login` or `/auth/register`, leaving React with `user` state while subsequent `/documents/*` and `/audit/*` requests returned `401 Authentication required`.
- **How It Was Fixed:** Enabled same-origin `/api` proxying in `client/vercel.json` and forced `*.vercel.app` traffic through same-origin `/api` in `client/src/services/api.js`, making `tv_access_token` a first-party cookie compatible with both `SameSite=Lax` and `SameSite=None` across all browsers (including Incognito/Safari), added clean unauthorized session clearing in `AuthContext.jsx`, verified `server/` tests and `client/` build, committed, and pushed to `origin/main`.
- **Commit:** `d0dae16`


## 2026-12-09 — Upgrade UI to Luminous Obsidian Grid & Emerald Glass Aesthetic

- **What Was Asked:** Apply the uploaded dark obsidian grid + luminous emerald top-edge glow dashboard mockup UI across the TrustVault frontend.
- **What Was Generated:** Updated `client/src/index.css` (`.tv-grid-bg` geometric dark grid + emerald radial atmosphere, `.tv-card` top-center emerald rim hairline & subtle inner glow, `.tv-btn-primary` luminous gradient CTA); added shared `getFileAccentClass` helper in `client/src/utils/formatters.js`; updated `client/src/layouts/DashboardLayout.jsx` (`TRUSTVAULT` wordmark, glowing active pill, circular avatar user card, status-dot email pill, rose-outlined `Sign Out`), `client/src/pages/{DashboardPage.jsx,MyDocumentsPage.jsx,SharedWithMePage.jsx,AdminConsolePage.jsx,LandingPage.jsx,LoginPage.jsx,RegisterPage.jsx}`, and `client/src/components/{ProtectedRoute.jsx,PreviewModal.jsx,ShareModal.jsx}`; updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Consolidated the grid backdrop, card rim-glow pseudo-elements, primary button styling, and file-type accent colors into shared `index.css` and `formatters.js` helpers without changing routes, auth logic, or API integrations, verified `npm run build` inside `client/`, committed, and pushed to `origin/main`.
- **Commit:** `1b61965`


## 2026-12-09 — Match Reference Shield Logo & Space Grotesk TRUSTVAULT Typography

- **What Was Asked:** Use the exact open-corner checkmark shield emblem and geometric `TRUSTVAULT` display typography from the uploaded reference UI across the project.
- **What Was Generated:** Created reusable `client/src/components/TrustVaultLogo.jsx` (custom SVG shield with top-right checkmark breakaway + emerald-teal gradient glow using React `useId()` and wide-tracked `Space Grotesk` bold `TRUST` + medium gradient `VAULT` wordmark); loaded `Space Grotesk` in `client/index.html` with matching SVG favicon and added `fontFamily.display` in `client/tailwind.config.js` plus `h1 { @apply font-display; }` in `client/src/index.css`; integrated `<TrustVaultLogo />` across `DashboardLayout.jsx`, `LandingPage.jsx`, `LoginPage.jsx`, and `RegisterPage.jsx`; updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed (prevented duplicate SVG gradient `<linearGradient>` DOM IDs across multiple instances via `useId()`).
- **How It Was Fixed:** Built a single shared `<TrustVaultLogo />` component and configured `font-display` globally for headings, verified `npm run build` inside `client/`, committed, and pushed to `origin/main`.
- **Commit:** `c17017b`


## 2026-12-09 — Capitalize Landing Subtitle Words (Title Case) & Prepare For Reference Landing Page

- **What Was Asked:** Change the Landing page subtitle so the first letter of every word is capitalized (`Confidential Document Sharing With Server-Enforced Access Control.`) and prepare to build out the full landing page once the user shares the reference image.
- **What Was Generated:** Updated the subtitle text in `client/src/pages/LandingPage.jsx` to Title Case (`Confidential Document Sharing With Server-Enforced Access Control.`), updated the corresponding quote in `README.md`, and updated `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Applied Title Case capitalization directly to the subtitle paragraph in `LandingPage.jsx` and documentation without modifying layout or routing ahead of the user's upcoming reference screenshot, then verified `npm run build` inside `client/`.
- **Commit:** `b03493b`


## 2026-12-09 — Match Reference Concentric Vault-Dial Glassmorphism Landing & Auth Experience

- **What Was Asked:** Use the uploaded reference image featuring concentric precision vault-dial rings, glowing emerald shield halo, translucent obsidian frosted card, and luminous `Sign In` / dark-glass `Create Account` actions for the project's landing experience.
- **What Was Generated:** Created `client/src/components/VaultDialBackdrop.jsx` (72-tick concentric radial dial SVG with specular top-right emerald arc glow and core ambient halo), added `.tv-vault-card` translucent glassmorphism styles and luminous emerald `.tv-btn-primary` gradient styling in `client/src/index.css`, enhanced stacked shield glow & inner rim bevel in `client/src/components/TrustVaultLogo.jsx`, updated `client/src/pages/LandingPage.jsx` to feature the vault-dial backdrop while preserving the Title Case tagline (`Confidential Document Sharing With Server-Enforced Access Control.`) and `/dashboard` redirect, applied subtle `VaultDialBackdrop` + `.tv-vault-card` consistency to `LoginPage.jsx` and `RegisterPage.jsx`, and updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Parameterized radial dial ticks cleanly via a static angle calculation array in `VaultDialBackdrop.jsx`, used unique `useId()` SVG filter/gradient IDs, preserved exact server auth/redirect behavior, and verified `npm run build` inside `client/`.
- **Commit:** `b03493b`


## 2026-12-09 — Move Page Headings Into Sticky Top Header Bar Across All Pages

- **What Was Asked:** Move the page title highlighted in the uploaded screenshot (`Welcome back, <name>`) into the top-left navbar space and apply the same top-bar heading placement consistently across all workspace pages.
- **What Was Generated:** Added route-aware `getPageTitle(pathname, user)` (`STATIC_PAGE_TITLES` lookup + normalized pathname) and rendered the `<h1>` page title in the sticky `<header>` of `client/src/layouts/DashboardLayout.jsx` (`Welcome back, <name>`, `My Documents`, `Shared With Me`, `Audit Trail`, `Admin Security Console`); removed redundant `<h1>` headings from `DashboardPage.jsx`, `MyDocumentsPage.jsx`, `SharedWithMePage.jsx`, `AuditTrailPage.jsx`, and `AdminConsolePage.jsx` while preserving action controls (`Upload Document`, `Metadata & Governance Only` pill, and `Verify Audit Chain Integrity`); updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Normalized trailing slashes on `location.pathname`, constrained header title overflow with `min-w-0` + `truncate`, retained `ShieldAlert` in the `AdminConsolePage` governance badge, verified `npm run build` inside `client/`.
- **Commit:** `6672e23`


## 2026-12-10 — Enterprise Responsive UI, Accessibility, CSP Compliance & Honest Security Boundaries

- **What Was Asked:** Redesign the Landing page and polish the full TrustVault frontend across phone, tablet, and desktop layouts using the uploaded dual desktop/phone showcase as structural reference while strictly preserving all backend auth, authorization, CSRF/proxy, upload, share, download, revocation, and audit logic; invent zero unimplemented certifications/metrics/features; explicitly communicate that view-only access cannot prevent screenshots or copying and revocation cannot erase previously downloaded files; handle ultra-long filenames and emails without horizontal overflow; enforce accessible contrast, visible keyboard focus, explicit labels, comfortable touch targets, reduced-motion support, and CSP hygiene; and keep all edits private without committing, pushing, or deploying.
- **What Was Generated:** Rebuilt `client/src/pages/LandingPage.jsx` with skip link, sticky header nav, 2-column hero + illustrative workspace preview (free of unimplemented certifications/watermarks/counters), `01`–`04` capabilities strip, 3-step workflow, and Security Scope & Honest Boundaries section; updated `client/src/index.css` (`:focus-visible` outlines, `@media (prefers-reduced-motion: reduce)`, `overflow-x-clip`, `.tv-dial-core`, `.tv-btn-secondary`, >=44px control heights) and removed inline `style` from `client/src/components/VaultDialBackdrop.jsx` for strict CSP cleanliness; upgraded `DashboardLayout.jsx` (header email truncation, sidebar email wrapping, `Escape`-closable drawer, `overflow-x-clip`, skip link, `min-h-[44px]` touch targets), `DashboardPage.jsx`, `LoginPage.jsx` (changed inaccurate "encrypted documents" phrasing to "private document workspace"), `RegisterPage.jsx`, `ProtectedRoute.jsx`, `MyDocumentsPage.jsx`, `SharedWithMePage.jsx`, `AuditTrailPage.jsx`, `AdminConsolePage.jsx`, `ShareModal.jsx`, and `PreviewModal.jsx` with mobile card layouts (`md:hidden`), `[overflow-wrap:anywhere]`/`break-all` wrapping, explicit `htmlFor`/`id`/`aria-label`/`role="dialog"` + `Escape` handling, WCAG-AA text contrast, and contextual security-boundary disclosures; synchronized `README.md`, `THREATS.md`, and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** (1) `DashboardLayout` header email badge had no `max-w`/`truncate` and user card lacked `flex-1` / wrapped email, risking horizontal overflow on narrow viewports with long emails; (2) `LoginPage` subheadline said `"Access your encrypted documents"` rather than accurate private server-stored workspace phrasing; (3) Filter selects and admin controls in `AuditTrailPage`, `AdminConsolePage`, `ShareModal`, and `MyDocumentsPage` dropzone lacked explicit `htmlFor`/`id`/`aria-label` bindings, `VaultDialBackdrop` had an inline `style` attribute, and mobile viewports relied solely on horizontal table scrolling; (4) `ShareModal` candidate search rows lacked `min-w-0 flex-1` before the `"Select"` label.
- **How It Was Fixed:** Applied CSS-only `.tv-dial-core` class, bounded flex children with `min-w-0 flex-1` + `[overflow-wrap:anywhere]`/`break-all`, added `md:hidden` card lists across all table-based pages, added full label/keyboard/modal accessibility, documented honest security scope boundaries on both Landing and active workflows, verified `npm run build` inside `client/` and `npm test` inside `server/`, and kept all changes strictly uncommitted in the local working tree.
- **Commit:** `10b805e`


## 2026-12-10 — Unblock Landing Page On Backend Cold Starts & Add Axios Timeouts

- **What Was Asked:** Diagnose why opening the live Vercel URL showed `"Loading TrustVault…"` indefinitely and apply the fix to prevent blocking visitors on slow or sleeping backend session checks.
- **What Was Generated:** Removed the blocking `if (loading)` gate from `client/src/pages/LandingPage.jsx` so the public Landing page renders immediately while `AuthContext` still runs `/api/auth/session` in the background (pre-warming Render and redirecting if signed in); added bounded timeouts (`30000` ms default, `20000` ms on `authApi.session`/`me`, `60000` ms on `documentApi` transfers) plus `ECONNABORTED`/timeout handling in `client/src/services/api.js`; added a 3-second delayed cold-start status message in `client/src/components/ProtectedRoute.jsx`; updated `README.md` and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** Previously, `LandingPage.jsx` blocked rendering behind `Loading TrustVault…` until `GET /api/auth/session` settled, and Axios had no `timeout` configured, causing cold-starting or unreachable backends to freeze the homepage indefinitely.
- **How It Was Fixed:** Rendered `LandingPage` immediately while keeping background `if (user) return <Navigate to="/dashboard" replace />` redirect, enforced explicit Axios timeouts with user-safe timeout errors, added cold-start messaging in `ProtectedRoute`, verified `npm run build` in `client/`, and kept changes local pending user commit approval.
- **Commit:** `8bdf548`


## 2026-12-10 — Restore Minimal Concentric Vault-Dial Landing Page With Non-Blocking Render

- **What Was Asked:** Remove the expanded multi-section Landing page and restore the previous minimal glassmorphic entry Landing page with the concentric vault-dial backdrop (`VaultDialBackdrop`).
- **What Was Generated:** Restored the centered `.tv-card tv-vault-card` entry card with `<VaultDialBackdrop />`, stacked `<TrustVaultLogo size="lg" stacked />`, Title Case tagline (`Confidential Document Sharing With Server-Enforced Access Control.`), luminous `Sign In` CTA, and `.tv-btn-secondary` `Create Account` button in `client/src/pages/LandingPage.jsx` while keeping immediate non-blocking render (no `if (loading)` screen freeze), accessible touch targets/focus rings, and `overflow-x-clip overflow-y-auto`; preserved all workspace responsive card views, accessibility improvements, Axios timeouts, and workflow honest-scope disclosures (`ShareModal.jsx`, `PreviewModal.jsx`, `SharedWithMePage.jsx`, `MyDocumentsPage.jsx`); updated `README.md`, `THREATS.md`, and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** None observed.
- **How It Was Fixed:** Restored the `6672e23` Landing layout cleanly without reintroducing the `if (loading)` cold-start hang, verified `npm run build` inside `client/` and `npm test` inside `server/`, and kept changes local pending user commit approval.
- **Commit:** `8428a1d`


## 2026-12-10 — Real-Time Shared Permission Sync & Instant UI Revocation State Cleanup

- **What Was Asked:** Update `client/src/pages/SharedWithMePage.jsx` and `client/src/components/ShareModal.jsx` so permission toggles (`view` ↔ `download`) and revocations update immediately without a manual browser refresh while keeping server-side authorization intact: add 5-second visible-tab polling + window focus listeners in `SharedWithMePage.jsx` using `loadSharedDocuments()` (`GET /api/documents/shared`), display `'Access to this document was revoked by the owner.'` and remove the revoked doc from state on any `403`/`404` Preview or Download error, disable share row actions while `PATCH`/`DELETE` requests run in `ShareModal.jsx` and refresh `GET /api/documents/:id/shares` upon completion, run `npm run build` inside `client/`, and update docs per `AGENTS.md`.
- **What Was Generated:** Updated `client/src/pages/SharedWithMePage.jsx` (`loadSharedDocuments`, 5s `visibilityState === "visible"` interval + `focus`/`visibilitychange` refresh, `downloadingId` guard, immediate `403`/`404` revocation removal with `'Access to this document was revoked by the owner.'`, and `previewDocRef` active preview revocation guard), `client/src/components/PreviewModal.jsx` (`onAccessDenied` callback on `403`/`404`), and `client/src/components/ShareModal.jsx` (`pendingShares` per-share lock disabling both `<select>` and `Revoke` button with `"Revoking…"` label during `PATCH`/`DELETE`, followed by silent `loadShares({ silent: true })` refresh from `GET /api/documents/:id/shares`); updated `README.md`, `THREATS.md`, and `PROMPTS.md` per `AGENTS.md`.
- **Flaws Caught:** (1) Initial draft updated `previewDoc` inside a state updater while triggering `setError(...)` inside the updater and returning a fresh object every 5s poll, which risked React StrictMode double-render side effects and re-fetching `/preview` every 5 seconds while previewing; (2) Without forwarding `403`/`404` errors out of `PreviewModal.jsx`, clicking `Preview` on a newly revoked document would only show an internal modal error rather than alerting `'Access to this document was revoked by the owner.'` and evicting the document row immediately.
- **How It Was Fixed:** Tracked active preview via `previewDocRef` outside React state updaters (only closing and evicting when missing from refreshed `nextDocs`), wired `onAccessDenied` from `PreviewModal.jsx` to `SharedWithMePage.jsx`, kept background `loadShares`/`loadSharedDocuments` polls silent (`silent: true`) to avoid wiping revocation alerts or showing loading skeletons, and verified `npm run build` cleanly in `client/`.
- **Commit:** `[COMMIT_HASH]`
