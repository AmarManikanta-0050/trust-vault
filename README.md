# TrustVault

> Secure document-sharing platform built on the **MERN stack** (MongoDB, Express, React, Node.js) with **MongoDB GridFS** private binary document storage (`trustvault_files`).

---

## Overview

TrustVault enables document owners to upload, share, and manage sensitive documents with strict server-side access control, instant share revocation, granular permissions, and a tamper-evident audit trail. Every architectural and implementation choice is anchored to five core security guarantees documented in [THREATS.md](THREATS.md).

---

## Architecture & Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | React + Vite + Tailwind CSS (`client/`) | Enterprise SaaS UI (Landing, Auth, Dashboard, My Documents, Shared With Me, Audit Trail, Admin Console) with Axios (`withCredentials: true`) |
| **Backend API** | Node.js + Express (`server/`) | Authentication, session revocation, central authorization (`G1`–`G4`), file validation, private GridFS streaming, document sharing/revocation, and audit recording (`G5`) |
| **Database** | MongoDB + Mongoose | `User`, `Session`, `Document`, `Share`, `AuditEvent`, and `AuditHead` collections |
| **Binary File Storage** | MongoDB GridFS (`trustvault_files`) | Private chunked document storage via `mongoose.mongo.GridFSBucket` on `MONGODB_URI` with Express-proxied streaming (zero public file URLs) |

---

## Core Security Guarantees (G1–G5)

See [THREATS.md](THREATS.md) for threat scenarios, code mitigations, and test evidence for each guarantee:

- **G1 — Unauthorized Access:** Prevent unauthenticated or unauthorized access to API routes, metadata, and private GridFS document chunks.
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
  - `POST /api/auth/register` — Validates input, enforces `bcrypt` password hashing, activates accounts immediately (`accountStatus: "active"`, `emailVerified: true`) upon registration so users can register, log in, search, and share right away without email verification, and prevents public registration from assigning `accountRole: "admin"`.
  - `POST /api/auth/login` — Authenticates by email or username, rejects disabled accounts, creates an active `Session` record in MongoDB, and issues a short-lived signed JWT inside an `HttpOnly`, `SameSite=Lax` cookie (`tv_access_token`).
  - `POST /api/auth/logout` — Revokes the active `Session` in MongoDB (`status: "revoked"`, `revokedAt`) and clears the auth cookie.
  - `GET /api/auth/session` — Non-failing client bootstrap session probe returning `{ authenticated: true, user }` for valid sessions or `{ authenticated: false, user: null }` (clearing stale cookies) without triggering unauthenticated `401` console errors.
  - `GET /api/auth/me` — Strictly verifies JWT, active MongoDB `Session`, and active MongoDB `User` (`401`/`403` when invalid) before returning sanitized user details.
- **Active User Search (`/api/users`):**
  - `GET /api/users/search?q=` — Protected by `authenticate` + `requireVerified` (active-account guard); searches active users by email or username (with escaped regex) and returns minimal `{ _id, fullName, username, email }`, excluding self and disabled accounts.
- **Private Document Upload, Access, Streaming & Deletion (`/api/documents`):**
  - `POST /api/documents` — Validates multipart uploads via `multer` memory storage (`10 MB` max), extension allowlist (`pdf`, `doc`, `docx`, `txt`, `xls`, `xlsx`, `ppt`, `pptx`, `png`, `jpg`, `jpeg`, `webp`), declared MIME type, `file-type` magic-byte signatures (plus strict UTF-8/control-char check for `.txt`), non-empty size, and safe normalized filenames. Generates backend UUID keys (`docs/<ownerId>/<uuid>.<ext>`), computes SHA-256 checksums, streams binary chunks into the private MongoDB GridFS bucket (`trustvault_files`) via `uploadPrivateObject`, saves `Document` records (`status: "active"`), and performs compensating GridFS deletion (`deletePrivateObject`) if the MongoDB metadata write fails.
  - `GET /api/documents/owned` — Lists active documents owned by the authenticated user while excluding internal `storageKey`.
  - `GET /api/documents/shared` — Lists active documents shared with the authenticated user via active `Share` records, including `permission` (`"view"` or `"download"`), owner details, and excluding `storageKey`.
  - `GET /api/documents/:id` — Enforces live MongoDB authorization (`authorizeDocument("metadata")`) and returns sanitized metadata (excluding `storageKey`) for owners or active recipients.
  - `GET /api/documents/:id/preview` — Enforces `authorizeDocument("preview")`; streams supported formats (`pdf`, `png`, `jpg`, `jpeg`, `webp`, `txt`) directly from private GridFS (`getPrivateObjectStream`) through Express with `Content-Disposition: inline`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store, private`, and returns a restricted-preview JSON response for unsupported Office formats without reading raw bytes from GridFS.
  - `GET /api/documents/:id/download` — Strictly enforces owner or `permission === "download"` (`authorizeDocument("download")`) and streams raw bytes from private GridFS with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
  - `DELETE /api/documents/:id` — Enforces ownership (`authorizeDocument("owner")`) and soft-deletes the document (`status: "deleted"`, `deletedAt`), immediately blocking all subsequent access.
- **Document Sharing & Immediate Revocation (`/api/documents/:id/shares`):**
  - All endpoints strictly enforce `document.ownerId.equals(req.user._id)` on the server (`authorizeDocument("owner")`):
  - `POST /api/documents/:id/shares` — Grants `"view"` or `"download"` access to an active recipient (rejecting self-sharing, disabled recipients, duplicate active shares, and non-owners).
  - `GET /api/documents/:id/shares` — Lists active share grants for the owned document.
  - `PATCH /api/documents/:id/shares/:shareId` — Verifies `share.documentId.equals(document._id)` and active status before updating `"view"` / `"download"` permission.
  - `DELETE /api/documents/:id/shares/:shareId` — Verifies `share.documentId.equals(document._id)` and immediately sets `status: "revoked"` and `revokedAt: new Date()`.
- **Tamper-Evident Audit Trail (`/api/audit`, append-only):**
  - Canonical JSON SHA-256 hash chaining (`H(n) = SHA256(H(n-1) + canonicalEvent)`) starting from a fixed genesis hash (`0` × 64) via [auditHash.js](server/src/utils/auditHash.js), stripping sensitive metadata keys (`password`, `token`, `cookie`, `jwt`, `secret`).
  - Atomic `AuditEvent` + `AuditHead` (`_id: "main-audit-chain"`) writes via MongoDB transactions (with serialized fallback for standalone/mocked runs) across registration, login, failed login, logout, upload, share, permission change, preview, download, revoke, soft delete, denied access attempts, and admin actions.
  - `GET /api/audit/my-documents` — Paginated, filterable (`action`, `outcome`, `documentId`) audit trail for documents owned by the authenticated user.
  - `GET /api/audit/documents/:id` — Enforces `document.ownerId.equals(req.user._id)` before returning that document's audit history.
  - Zero `PUT`, `PATCH`, or `DELETE` audit endpoints exist anywhere in the API.
- **Administrative Controls (`/api/admin`, protected by `authenticate` + `requireAdmin`):**
  - `GET /api/admin/users` and `PATCH /api/admin/users/:id/status` — Lists users and enables/disables accounts, automatically revoking all active `Session` records when disabling an account.
  - `GET /api/admin/audit` and `GET /api/admin/audit/verify` — Global security audit view and full chain integrity verifier returning `{ valid, totalEvents, brokenAtSequence }`.
  - `POST /api/admin/documents/:id/share`, `/revoke`, and `/delete` — Exceptional administrative controls requiring a non-empty `reason` string (`400` if missing) and recording an audited admin event; administrators receive no automatic access to document content (`/preview` or `/download`).
  - **Admin Seeding CLI (`npm run seed:admin`):** [seedAdmin.js](server/src/scripts/seedAdmin.js) provisions or promotes an admin account safely from `ADMIN_EMAIL`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`.
- **Security Middleware & Health Check:**
  - Central authorization engine ([permission.service.js](server/src/services/permission.service.js) & [authorizeDocument.js](server/src/middleware/authorizeDocument.js)) querying live MongoDB `User`, `Document`, and `Share` records on every protected request.
  - Dedicated `/api/auth/login` rate limiter (`express-rate-limit`) returning `429 RATE_LIMITED`.
  - Centralized `notFoundHandler` and `errorHandler` returning normalized JSON errors (`413` for `>10 MB`, `415` for unsupported/spoofed types, `503` for storage outages) without stack traces, DB URIs, filesystem paths, or secrets.
  - Security headers (`helmet` with `Cross-Origin-Resource-Policy: cross-origin`), strict exact-origin CORS (`CLIENT_URL` plus normalized default origins `https://trust-vault-tawny.vercel.app` and `http://localhost:5173`, `OPTIONS` `204`), and `GET /api/health`.

- **Frontend Application (`client/`, React + Vite + Tailwind CSS — Responsive Obsidian & Emerald Glass Theme):**
  - **Public Pages:** Concentric vault-dial frosted glass entry Landing page (`VaultDialBackdrop`, stacked `TRUSTVAULT` emblem, `"Confidential Document Sharing With Server-Enforced Access Control."`, `Sign In` / `Create Account` actions, immediate non-blocking initial render, and background `/dashboard` redirect for already signed-in users); plus concentric vault-dial Login (`POST /api/auth/login`) and Register (`POST /api/auth/register` followed by immediate session sign-in into `/dashboard`) pages with accessible password show/hide visibility toggles.
  - **Dashboard & Navigation Layout:** Responsive desktop sidebar (`TRUSTVAULT` header, luminous emerald active pill, circular avatar profile card displaying wrapped long emails, rose-accent `Sign Out`), Escape-dismissible mobile drawer (`DashboardLayout`), overflow-safe truncated sticky header page titles (`Welcome back, <name>`, `My Documents`, `Shared With Me`, `Audit Trail`, `Admin Security Console`), summary counts (owned docs, shared with me, recent audit events), conditional Admin Console link (`user.accountRole === "admin"`), reusable emerald/rose `ToastContext` notifications, global WCAG-AA focus-visible rings, >=40–44px touch targets, and `prefers-reduced-motion` support.
  - **My Documents Page:** Keyboard-accessible drag-and-drop/file upload dropzone (validating the 12-extension allowlist and `10 MB` cap), compact real-time filename filter search input above the list, direct upload CTA button on empty state, mobile card layout (`md:hidden`) and bounded desktop table (`[overflow-wrap:anywhere]` for ultra-long filenames), inline `PreviewModal` (`Escape`-dismissible, honest server-stream notice, rendering PDFs, images, and escaped text via `/api/documents/:id/preview` or restricted Office message), Download button, Soft-Delete button, and `ShareModal` (active user search, `view`/`download` grant, permission toggle and immediate revoke with disabled in-flight controls + auto-refresh via `GET /api/documents/:id/shares`, toast confirmations, and honest scope disclosure).
  - **Shared With Me Page:** Responsive mobile card + bounded desktop table lists using `loadSharedDocuments()` (`GET /api/documents/shared`) with automatic 5s visible-tab polling and window-focus/visibility refresh so permission downgrades (`Can Download` -> `View Only`) and revocations reflect immediately without manual reload; clears revoked items immediately on `403`/`404` Preview or Download errors with `'Access to this document was revoked by the owner.'`, disabled Download state for `view`-only grants, and honest view-only boundary disclosure.
  - **Audit Trail Page:** Accessible labelled filters (`action`, `outcome`, `documentId`), paginated owner audit history in both mobile card cards and desktop table format showing sequence numbers, timestamps, actors, and SHA-256 hashes.
  - **Admin Console Page:** Visible when `user.accountRole === "admin"`; responsive card + table views for user management (`Activate`/`Disable`) and global security audit log, one-click `Verify Audit Chain Integrity` button (`/api/admin/audit/verify`), and labelled mandatory-reason exceptional `share`/`revoke`/`delete` controls with zero preview/download buttons.
  - **API & Deployment Config:** Axios client (`withCredentials: true`, `30s` default request timeout, `20s` session check timeout, `60s` file upload/stream timeout, friendly timeout error normalization, and `resolveApiBaseUrl()` using same-origin `/api` automatically on `*.vercel.app` via `client/vercel.json` and Vite dev proxy in development), `ProtectedRoute` cold-start guidance after 3s on sleeping backends, Vite dev proxy forwarding `/api` to `http://localhost:5000`, and `client/vercel.json` proxying `/api/:path*` to `https://trust-vault-80l4.onrender.com/api/:path*` alongside the SPA fallback rewrite.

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
├── client/
│   ├── .env.example                    # Frontend API base URL template (VITE_API_BASE_URL)
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json                     # Vercel /api proxy rewrite + SPA fallback rule
│   ├── vite.config.js                  # Vite dev server + /api -> http://localhost:5000 proxy
│   └── src/
│       ├── App.jsx                     # React Router routes & protected/admin guards
│       ├── index.css                   # Tailwind CSS entrypoint
│       ├── main.jsx
│       ├── components/
│       │   ├── PreviewModal.jsx        # Inline PDF/image/text blob preview + restricted Office notice
│       │   ├── ProtectedRoute.jsx      # Auth & admin route guard
│       │   ├── ShareModal.jsx          # User search, share grant, permission change, immediate revoke
│       │   ├── TrustVaultLogo.jsx      # Custom emerald shield mark + Space Grotesk TRUSTVAULT wordmark
│       │   └── VaultDialBackdrop.jsx   # Precision concentric vault-lock dial ring backdrop SVG
│       ├── context/
│       │   ├── AuthContext.jsx         # Session auth context (/auth/me, login, register, logout)
│       │   └── ToastContext.jsx        # Reusable emerald/rose auto-dismissing toast notification provider
│       ├── layouts/
│       │   └── DashboardLayout.jsx     # Responsive sidebar & mobile navigation layout
│       ├── pages/
│       │   ├── AdminConsolePage.jsx    # Admin user controls, global audit, verify chain, reasoned actions
│       │   ├── AuditTrailPage.jsx      # Owner filterable & paginated audit history
│       │   ├── DashboardPage.jsx       # Vault summary stats & recent activity
│       │   ├── LandingPage.jsx         # Minimal glassmorphic Sign In / Create Account entry page
│       │   ├── LoginPage.jsx           # Login form
│       │   ├── MyDocumentsPage.jsx     # Dropzone upload, owned list, preview, download, share, delete
│       │   ├── RegisterPage.jsx        # Registration form
│       │   └── SharedWithMePage.jsx    # Shared documents with owner info, badges & download gating
│       ├── services/
│       │   └── api.js                  # Axios client (withCredentials: true) & typed API helpers
│       └── utils/
│           └── formatters.js           # Client file validation, byte/date formatters, hash truncation & icon accents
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
        │   └── storage.js              # MongoDB GridFS bucket configuration & validation helpers
        ├── controllers/
        │   ├── admin.controller.js     # HTTP handlers for /api/admin/*
        │   ├── audit.controller.js     # HTTP handlers for /api/audit/*
        │   ├── auth.controller.js      # HTTP handlers for /api/auth/*
        │   ├── document.controller.js  # HTTP handlers for /api/documents/* (upload, list, preview, download, delete)
        │   ├── share.controller.js     # HTTP handlers for /api/documents/:id/shares/*
        │   └── user.controller.js      # HTTP handlers for /api/users/search
        ├── middleware/
        │   ├── authenticate.js         # JWT + live MongoDB Session & User verification middleware
        │   ├── authorizeDocument.js    # Route guard invoking authorizeDocumentAccess
        │   ├── errorHandler.js         # 404 handler and secret-safe centralized error middleware
        │   ├── rateLimit.js            # Login rate limiter (express-rate-limit)
        │   ├── requireAdmin.js         # Administrator role guard with audited denial
        │   └── requireVerified.js      # Active account guard for recipient search & owner audit
        ├── models/
        │   ├── AuditEvent.js           # Append-only audit event schema
        │   ├── AuditHead.js            # Main audit chain head singleton schema
        │   ├── Document.js             # Document metadata schema with immutable ownerId & hidden storageKey in JSON
        │   ├── Session.js              # Revocable session schema
        │   ├── Share.js                # Document share ACL schema with partial unique active index
        │   └── User.js                 # User account schema with hidden password/token hashes
        ├── routes/
        │   ├── admin.routes.js         # /api/admin routes (users, global audit, verify, reasoned doc actions)
        │   ├── audit.routes.js         # /api/audit read-only owner audit routes
        │   ├── auth.routes.js          # /api/auth routes
        │   ├── document.routes.js      # /api/documents routes (upload, listing, access, streaming, delete, nested shares)
        │   ├── share.routes.js         # /api/documents/:id/shares owner-only routes
        │   └── user.routes.js          # /api/users routes
        ├── scripts/
        │   └── seedAdmin.js            # CLI/npm script (npm run seed:admin) to create or promote admin accounts
        ├── services/
        │   ├── admin.service.js        # Admin user status management & reasoned exceptional document controls
        │   ├── audit.service.js        # Atomic hash-chained AuditEvent/AuditHead persistence & chain verification
        │   ├── auth.service.js         # Registration, login, session creation, and logout logic
        │   ├── document.service.js     # Private upload, compensating GridFS rollback, listing, streaming, soft delete
        │   ├── permission.service.js   # Central live-MongoDB authorizeDocumentAccess engine
        │   ├── share.service.js        # Share creation, listing, permission update, and immediate revocation
        │   ├── storage.service.js      # Private MongoDB GridFSBucket (trustvault_files) upload, stream & delete wrapper
        │   └── user.service.js         # Minimal active-user search service
        ├── utils/
        │   ├── auditHash.js            # Deterministic canonical JSON serialization & SHA-256 chain hashing
        │   ├── errors.js               # Operational AppError class hierarchy (400–503)
        │   ├── fileValidation.js       # Multer memory upload, extension/MIME/magic-byte & UTF-8 validation
        │   └── token.js                # JWT sign/verify, opaque token hashing, cookie option helpers
        └── tests/
            ├── audit.test.js           # G5 hash chain, audit logging, admin controls, tamper detection & seed tests
            ├── auth.test.js            # Auth API, session revocation, rate limit, and error leak tests
            ├── authorization.test.js   # G1–G4 security tests (IDOR, revocation, view/download, owner controls, search)
            ├── documents.test.js       # Upload, >10MB (413), spoofing (415), rollback, and isolation tests
            ├── e2eScenario.test.js     # Complete 3-user PRD 17.9 scenario (Alice, Bob, Charlie + Admin verify)
            └── models.test.js          # Mongoose schema, index, and immutability unit tests
```

---

## Setup

- **Prerequisites:**
  - **Node.js** (`>=22.0.0` required by `file-type`, pinned in `server/package.json` `engines`) and **npm**
- **MongoDB** (local instance or MongoDB Atlas URI — also hosts the `trustvault_files` GridFS bucket)

### Environment Variables (`server/.env`)
Copy `server/.env.example` to `server/.env` and set values (never commit `.env` or `.env.*`):

- **Required at startup / deployment:**
  - `PORT` (default `5000`)
  - `MONGODB_URI`
  - `JWT_ACCESS_SECRET`
  - `CLIENT_URL`
- **Optional tuning, cookie policy & admin seeding variables:** `NODE_ENV`, `JWT_ACCESS_EXPIRES_IN`, `SESSION_TTL_DAYS`, `BCRYPT_SALT_ROUNDS`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` (`lax` in dev/test; `none` with `COOKIE_SECURE=true` in cross-origin Render + Vercel production), `LOGIN_RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_MAX`, `GRIDFS_BUCKET_NAME`, `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`

### Install, Run & Test (`server/` and `client/`)

```bash
# 1. Backend
cd server
npm install
cp .env.example .env   # then fill in MONGODB_URI and JWT_ACCESS_SECRET

# Run backend unit, integration & E2E security tests (uses mocked Mongoose/GridFS)
npm test

# Provision or promote an administrator account (requires ADMIN_EMAIL, ADMIN_USERNAME, ADMIN_PASSWORD)
npm run seed:admin

# Start backend dev server (http://localhost:5000)
npm run dev

# 2. Frontend (in a separate terminal)
cd client
npm install
npm run dev            # http://localhost:5173 (proxies /api -> http://localhost:5000)
npm run build          # production bundle in client/dist/
```

### Frontend Environment Variables (`client/.env`)
- `VITE_API_BASE_URL` (leave `/api` for Vite dev proxy; `*.vercel.app` deployments automatically route through same-origin `/api` via `client/vercel.json` so auth cookies remain first-party unless `VITE_USE_DIRECT_API=true` is set). Never place secrets in `VITE_*` variables.

---

## Project Governance & Workflow

- **Agent Rules:** [AGENTS.md](AGENTS.md)
- **Security Threat Model:** [THREATS.md](THREATS.md)
- **AI Development & Audit Log:** [PROMPTS.md](PROMPTS.md)
