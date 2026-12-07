# TrustVault

> Secure document-sharing platform built on the **MERN stack** (MongoDB, Express, React, Node.js) with **Cloudflare R2** object storage.

---

## Overview

TrustVault enables document owners to upload, share, and manage sensitive documents with strict server-side access control, instant share revocation, granular permissions, and a tamper-evident audit trail. Every architectural and implementation choice is anchored to five core security guarantees documented in [THREATS.md](THREATS.md).

---

## Architecture & Planned Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | React | Authenticated UI for document upload, sharing, permission management, revocation, and audit log viewing |
| **Backend API** | Node.js + Express | Authentication, authorization (`G1`–`G4`), presigned/mediated R2 access, and audit trail recording (`G5`) |
| **Database** | MongoDB | User accounts, document metadata, permission/ACL records, revocation state, and hash-chained audit logs |
| **Object Storage** | Cloudflare R2 | Private encrypted/access-controlled document blob storage (never publicly exposed) |

---

## Core Security Guarantees (G1–G5)

See [THREATS.md](THREATS.md) for threat scenarios, mitigations, and verification tests for each guarantee:

- **G1 — Unauthorized Access:** Prevent unauthenticated or unauthorized access to API routes, metadata, and R2 document objects.
- **G2 — Immediate Revocation:** Revoked users or share grants lose document access immediately across subsequent requests.
- **G3 — Permission Enforcement:** Enforce granular document permissions (e.g., view vs. download/edit) strictly on the server.
- **G4 — Owner-Only Controls:** Restrict administrative and destructive actions (sharing, permission changes, revocation, deletion) exclusively to the document owner.
- **G5 — Tamper-Evident Audit Trail:** Maintain an append-only, tamper-evident log of security-relevant document events.

---

## Features

- _Repository initialized with governance, threat model, and AI audit scaffolding. Application modules are not implemented yet._

---

## Folder Structure

```text
trust-vault/
├── AGENTS.md       # Permanent agent instructions & end-of-task documentation workflow
├── README.md       # Project overview, features, folder structure, and setup guide
├── THREATS.md      # Threat model and security guarantees (G1–G5)
├── PROMPTS.md      # Dated log of AI prompts, generated output, flaws caught, fixes, and commits
└── .gitignore      # Git exclusions (.env, .env.*, node_modules/, dist/, build/, .DS_Store)
```

---

## Setup

### Prerequisites
- **Node.js** (LTS) and **npm**
- **MongoDB** (local instance or MongoDB Atlas URI)
- **Cloudflare R2** bucket and S3-compatible API credentials

### Environment & Installation
> Application packages (`client/`, `server/`) have not been scaffolded yet. Once created, configure local `.env` files (never commit `.env` or `.env.*`) and install dependencies per workspace.

```bash
# Clone the repository
git clone https://github.com/AmarManikanta-0050/trust-vault.git
cd trust-vault
```

---

## Project Governance & Workflow

- **Agent Rules:** [AGENTS.md](AGENTS.md)
- **Security Threat Model:** [THREATS.md](THREATS.md)
- **AI Development & Audit Log:** [PROMPTS.md](PROMPTS.md)
