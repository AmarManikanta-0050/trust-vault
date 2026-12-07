# TrustVault Threat Model & Security Guarantees

This document defines the threat model, trust boundaries, and core security guarantees (**G1–G5**) for **TrustVault** (MERN + Cloudflare R2 secure document-sharing platform). As code and tests are added, every coding task must update the threat scenarios, code mitigations, and test cases below per [AGENTS.md](AGENTS.md).

---

## 1. System Scope, Assets & Trust Boundaries

### 1.1 Protected Assets
- **Document Blobs (Cloudflare R2):** Stored files that must never be publicly accessible or downloadable without valid authorization.
- **Document Metadata & ACLs (MongoDB):** Ownership records, share grants, permission levels, and revocation state.
- **Authentication & Signing Secrets:** JWT/session secrets, password hashes, and Cloudflare R2 API credentials.
- **Audit Log Chain (MongoDB):** Security event records and integrity hashes proving log continuity.

### 1.2 Trust Boundaries
- **Untrusted:** Browser client / React UI, incoming HTTP requests, query/body parameters, document filenames/uploads, and external callers.
- **Trusted (Server-Enforced):** Express/Node API middleware and controllers, MongoDB access layer, and server-side Cloudflare R2 SDK calls.
- **Security Principle:** Client UI controls are purely UX; **all** guarantees (`G1`–`G5`) must hold against direct HTTP requests bypassing the React frontend.

---

## 2. Guarantees Overview

| ID | Guarantee | Core Security Objective | Implementation Status |
| :--- | :--- | :--- | :--- |
| **G1** | **Unauthorized Access** | Block all unauthenticated or unauthorized access to API endpoints, metadata, and R2 blobs | Planned |
| **G2** | **Immediate Revocation** | Ensure revoked access takes effect immediately with no stale access window | Planned |
| **G3** | **Permission Enforcement** | Enforce exact granted permission levels server-side on every action | Planned |
| **G4** | **Owner-Only Controls** | Restrict sharing, permission updates, revocation, and deletion strictly to document owners | Planned |
| **G5** | **Tamper-Evident Audit Trail** | Record security events in an append-only, tamper-detectable audit log | Planned |

---

## 3. Security Guarantees (G1–G5)

### G1 — Unauthorized Access

- **Guarantee Statement:**  
  No unauthenticated user or unauthorized principal may read document metadata, fetch document contents, obtain valid Cloudflare R2 download/upload access, or invoke protected API routes.
- **Threat Scenarios:**
  - Direct API requests without an authentication token or with an expired, forged, or malformed JWT/session.
  - Direct access attempts against Cloudflare R2 object keys/URLs (guessing object paths or reusing leaked URLs).
  - Insecure Direct Object Reference (IDOR): authenticated User B requesting User A's unshared `documentId`.
  - Accidental exposure of R2 credentials, MongoDB URIs, or JWT secrets in client bundles, logs, or version control.
- **Code Mitigations:**
  - _Pending implementation:_ Authentication middleware on all protected routes; private R2 bucket (no public read access); backend authorization checks prior to streaming or issuing short-lived presigned R2 URLs; unpredictable R2 object keys; server-only `.env` secret handling.
- **Test Cases:**
  - _Pending implementation:_ Unauthenticated requests return `401`; forged/expired tokens return `401`; unauthorized authenticated requests to unshared documents return `403`/`404`; direct anonymous R2 bucket/object fetch is denied.

---

### G2 — Immediate Revocation

- **Guarantee Statement:**  
  Once a document owner revokes a recipient's access or disables a share grant, all subsequent requests by that recipient to view, download, or act on the document fail immediately.
- **Threat Scenarios:**
  - Recipient continues accessing a document via cached JWT claims, stale client state, or an open browser tab after revocation.
  - Recipient reuses a previously issued Cloudflare R2 presigned URL after the owner revokes access.
  - Race condition between concurrent revocation and download requests.
- **Code Mitigations:**
  - _Pending implementation:_ Live MongoDB share/revocation state checked on every document read/download request (never trusting static token claims for document access); backend-proxied downloads or tightly bounded presigned URL strategy aligned with revocation checks; atomic revocation state updates.
- **Test Cases:**
  - _Pending implementation:_ Grant access -> verify access succeeds -> revoke access -> immediately retry read/download with same valid session and confirm `403` denial.

---

### G3 — Permission Enforcement

- **Guarantee Statement:**  
  Authenticated recipients may perform only the exact operations permitted by their active grant (e.g., `view`/`read` vs. `download` or `edit`), enforced strictly on the backend.
- **Threat Scenarios:**
  - Vertical/horizontal privilege escalation where a `view`-only recipient invokes a `download`, `update`, or `share` API endpoint directly via `curl`/Postman.
  - Bypassing disabled UI buttons in the React frontend to trigger restricted server mutations.
  - Parameter tampering in request bodies (`role`, `permission`, `ownerId`) during share or document operations.
- **Code Mitigations:**
  - _Pending implementation:_ Dedicated server-side authorization middleware checking `(userId, documentId, requiredPermission)` against MongoDB ACL records; explicit allowlisting of mutable request fields; fail-closed default when permission is missing or unrecognized.
- **Test Cases:**
  - _Pending implementation:_ Verify each permission tier allows only its permitted actions and rejects higher-privilege endpoints (`403`) when invoked directly via API tests.

---

### G4 — Owner-Only Controls

- **Guarantee Statement:**  
  Only the verified owner of a document may share it, modify recipient permissions, revoke access, view full share management controls, or delete the document and its Cloudflare R2 object.
- **Threat Scenarios:**
  - Non-owner recipient (even with read/edit access) attempts to share the document with a third party, elevate their own permissions, or revoke another user.
  - Non-owner invokes `DELETE /documents/:id` to destroy the owner's document or orphan/corrupt R2 storage.
  - Ownership spoofing via client-supplied `ownerId` fields at upload or update time.
- **Code Mitigations:**
  - _Pending implementation:_ Server derives `ownerId` strictly from authenticated `req.user.id` on creation; owner-check guard verifying `document.ownerId.equals(req.user.id)` on all share, permission-change, revocation, and delete endpoints; coordinated MongoDB + R2 deletion handling.
- **Test Cases:**
  - _Pending implementation:_ Non-owner attempts to share, modify permissions, revoke, or delete a document return `403` and leave MongoDB ACLs and R2 objects unchanged; owner operations succeed.

---

### G5 — Tamper-Evident Audit Trail

- **Guarantee Statement:**  
  Every security-relevant action (uploads, views, downloads, failed access attempts, shares, permission changes, revocations, and deletions) is recorded in an append-only, tamper-evident audit log where retroactive modification, insertion, or deletion breaks cryptographic verification.
- **Threat Scenarios:**
  - Malicious actor or compromised privileged script deletes or alters MongoDB audit records to hide unauthorized access or exfiltration.
  - Silent action execution where sensitive operations (e.g., failed download, permission escalation attempt, revocation) bypass audit logging.
  - Audit log spoofing via forged timestamps, actor IDs, or non-deterministic payload serialization.
- **Code Mitigations:**
  - _Pending implementation:_ Centralized audit logging service invoked on success and security-failure paths; canonical event serialization with SHA-256 hash chaining (`prevHash` -> `entryHash` with monotonic sequence/timestamp); verification endpoint/utility to validate entire chain integrity and report exact break points.
- **Test Cases:**
  - _Pending implementation:_ Verify audit entries are created for all key actions and denials; verify chain validation passes on unmodified logs; tamper with a stored entry's fields or delete a middle entry in DB test and confirm chain verification detects tampering.

---

## 4. Threat-to-Guarantee Verification Matrix

| Guarantee | Primary Threat Focus | Code Location(s) | Test Suite(s) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **G1** | Unauthenticated / unauthorized & direct R2 access | _TBD_ | _TBD_ | Planned |
| **G2** | Post-revocation stale access & URL reuse | _TBD_ | _TBD_ | Planned |
| **G3** | API privilege escalation & UI bypass | _TBD_ | _TBD_ | Planned |
| **G4** | Non-owner share / permission / delete actions | _TBD_ | _TBD_ | Planned |
| **G5** | Audit log tampering, deletion, or omission | _TBD_ | _TBD_ | Planned |
