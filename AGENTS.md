# TrustVault Agent Instructions

These are permanent project instructions for any AI coding agent working in the TrustVault repository (**MERN + Cloudflare R2 secure document-sharing platform**).

---

## 1. Mandatory End-of-Task Documentation Protocol

At the end of **every** coding task you complete—before delivering your final response—you **must** automatically update all three living documentation files below so they reflect the exact current state of the codebase:

### 1.1 Update `README.md`
- **Features:** Document newly added or modified user-facing and backend capabilities accurately (never list unimplemented features as live).
- **Folder Structure:** Update the repository directory tree whenever files or directories are added, moved, or removed.
- **Setup:** Keep prerequisites, environment variables (names only, never secret values), install steps, build commands, and run/test instructions current.

### 1.2 Update `THREATS.md`
For every relevant security guarantee (**G1–G5**), keep the corresponding sections synchronized with your changes:
- **G1 — Unauthorized Access**
- **G2 — Immediate Revocation**
- **G3 — Permission Enforcement**
- **G4 — Owner-Only Controls**
- **G5 — Tamper-Evident Audit Trail**

Specifically update:
- **Threat Scenarios:** Add or refine concrete attack vectors affected by the change.
- **Code Mitigations:** Link the exact file paths, middleware, handlers, and cryptographic/storage mechanisms that enforce the guarantee.
- **Test Cases:** Record the unit, integration, or negative security test files and cases that verify the mitigation (and note any remaining coverage gaps honestly).

### 1.3 Append to `PROMPTS.md`
Append a new dated entry at the bottom of `PROMPTS.md` using `YYYY-MM-DD` format containing:
- **Date (`YYYY-MM-DD`) & Task Title**
- **What Was Asked:** Concise summary (or verbatim record) of the user's request.
- **What Was Generated:** Files created/modified and behavior implemented.
- **Flaws Caught:** Bugs, security vulnerabilities, missing edge cases, or incorrect assumptions identified during review or testing (or `None observed` if none were found).
- **How It Was Fixed:** Specific code changes, guards, or tests applied to resolve the flaws.
- **Commit:** `[COMMIT_HASH]` placeholder (to be replaced with the real commit SHA once committed).

---

## 2. Engineering & Security Guardrails

1. **Server-Side Enforcement:** Never rely on React/client UI checks for access control, ownership, revocation, or permissions (`G1`–`G4`); enforce all security invariants on the Express/Node backend and Cloudflare R2 integration.
2. **Fail Closed:** Reject malformed tokens, missing permissions, revoked shares, or inconsistent audit state by default.
3. **Secret Hygiene:** Never hardcode or commit `.env` values, MongoDB URIs, JWT secrets, or Cloudflare R2 keys. Keep `.env` and `.env.*` ignored via `.gitignore`.
4. **Honest Verification:** Run relevant checks/tests after edits and report only directly observed results in code comments, docs, and final responses.
