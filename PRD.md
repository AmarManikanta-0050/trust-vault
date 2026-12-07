# TRUSTVAULT
## Product Requirements Document (PRD)

**Product:** TrustVault — Secure Document Sharing & Tamper-Evident Audit Platform  
**Document Version:** 1.0  
**Status:** Approved for Development  
**Development Duration:** 4 Days  
**Project Type:** Individual Hackathon Assessment  
**Technology:** MERN Stack  
**Deployment:** Vercel + Render  
**Database:** MongoDB Atlas  
**File Storage:** Cloudflare R2 (private bucket)  

---

# 1. PRODUCT OVERVIEW

## 1.1 Product Vision

TrustVault is a secure document-sharing platform that enables individuals and organizations to upload confidential documents, share them with specific registered users, control their access permissions and maintain a verifiable history of every security-relevant action.

The application must ensure that:

- Documents remain private unless explicitly shared.
- Only authorized users can access documents.
- Owners control sharing permissions.
- Revoked permissions immediately stop subsequent access.
- View and download permissions are enforced separately.
- Security activities are recorded in an append-only audit system.
- Unauthorized access attempts are rejected by the backend.
- Audit manipulation can be detected through cryptographic verification.

## 1.2 Problem Statement

Traditional document-sharing applications can expose confidential information through:

- Publicly accessible file links.
- Incorrect access-control implementation.
- Predictable document identifiers.
- Reusable download URLs.
- Improper permission checks.
- Insecure administrative privileges.
- Incomplete or editable audit logs.

TrustVault addresses these weaknesses by implementing centralized server-side authorization, private object storage, immediate permission checks and tamper-evident auditing.

## 1.3 Primary Objective

Build a deployed application that satisfies all five security guarantees:

| Guarantee | Description | Priority |
|---|---|---|
| G1 | No unauthorized document access | Critical |
| G2 | Immediate revocation | Critical |
| G3 | Permission-level enforcement | Critical |
| G4 | Owner-only document controls | Critical |
| G5 | Complete, tamper-evident audit trail | Critical |

## 1.4 Success Criteria

The project is successful when:

1. A user can register and verify their email.
2. A verified user can securely log in.
3. An owner can upload a private document.
4. An owner can share a document with another registered user.
5. Recipients can access documents only at their assigned permission level.
6. Owners can revoke previously granted access.
7. Revoked users cannot access documents through old URLs or document IDs.
8. Administrators can manage users and monitor audit activity without automatically accessing document contents.
9. Every required security event is recorded.
10. Audit integrity can be independently verified.
11. The application is deployed and accessible through a public URL.

---

# 2. PROJECT SCOPE

## 2.1 Features Included in Version 1.0

### Authentication
- User registration.
- Email verification.
- Login and logout.
- Password hashing.
- Secure cookie-based authentication.
- Session invalidation.
- Protected routes.
- Admin account provisioning.

### Document management
- Upload documents.
- View owned documents.
- View documents shared with the user.
- Display document metadata.
- Preview supported document formats.
- Download documents when permitted.
- Soft-delete owned documents.
- Track document status.

### Sharing and permissions
- Search users by email or username.
- Share individual documents.
- Assign view permission.
- Assign download permission.
- Change sharing permission.
- Revoke sharing.
- Display current sharing status.

### Administration
- View registered users.
- Disable and reactivate accounts.
- Monitor audit logs.
- Perform exceptional administrative share, revoke and delete operations.
- Require a reason for every exceptional action.
- Record administrative actions.

### Audit
- Record successful actions.
- Record failed logins.
- Record denied access.
- Record unauthorized attempts.
- Record administrative operations.
- Calculate cryptographic hashes.
- Maintain a hash chain.
- Export or store external checkpoints.
- Verify audit integrity.

## 2.2 Out of Scope

To protect the four-day deadline, the following are not required for Version 1.0:

- Real-time collaborative editing.
- Electronic signatures.
- OCR-based document searching.
- AI document summarization.
- Mobile applications.
- Public anonymous document sharing.
- Multi-organization enterprise tenancy.
- Advanced workflow approvals.
- Paid subscription management.
- Watermarking as a substitute for authorization.
- Guaranteed prevention of screenshots or copying.

These may be considered future enhancements.

---

# 3. USER ROLES AND PERMISSIONS

## 3.1 Role Architecture

TrustVault uses two types of account identities:

1. Normal registered user.
2. Administrator.

Document ownership and recipient status are relationships attached to individual documents, not mutually exclusive global user roles.

A user can own Document A while receiving access to Document B.

## 3.2 Normal User

A normal user can:

- Register.
- Verify email.
- Log in.
- Upload documents.
- View owned documents.
- Share owned documents.
- Revoke access to owned documents.
- Delete owned documents.
- Access documents shared with them.
- View their permitted audit history.

A normal user cannot:

- Share another user's document.
- Revoke another user's sharing permission.
- Delete another user's document.
- Download a view-only document.
- Access private documents through guessed identifiers.
- Modify audit records.

## 3.3 Document Owner

The owner is the user identified by `ownerId` in the document record.

Owner privileges:

- Upload.
- Preview.
- Download.
- Share.
- Change permissions.
- Revoke access.
- Soft-delete.
- View audit events relating to owned documents.

Ownership must be checked on the server.

## 3.4 Recipient

A recipient is a registered user with an active sharing record for a document.

Recipient permissions:

**View:**
- Preview supported content.
- Cannot download the original document.

**Download:**
- Preview supported content.
- Download the original document.

Neither permission allows sharing the document with another user.

## 3.5 Administrator

Administrators can:

- View registered users.
- Disable or reactivate accounts.
- Monitor security audit logs.
- Investigate denied requests.
- Perform exceptional document-sharing operations.
- Revoke access.
- Soft-delete documents.
- Review administrative activity.

Administrators cannot automatically preview or download confidential document contents.

Every exceptional administrative operation must include:
- Administrator ID.
- Target document ID.
- Target user ID, where applicable.
- Action.
- Mandatory reason.
- Timestamp.
- Audit record.

Admin creation must use a secure seed or provisioning script. Public registration must never create administrator accounts.

## 3.6 Permission Matrix

| Operation | Owner | View recipient | Download recipient | Admin |
|---|---:|---:|---:|---:|
| Upload | Yes | Yes | Yes | No by default |
| View owned file | Yes | No | No | No |
| Preview shared file | Yes | Yes | Yes | No |
| Download original | Yes | No | Yes | No |
| Share document | Yes | No | No | Exceptional |
| Revoke access | Yes | No | No | Exceptional |
| Soft-delete document | Yes | No | No | Exceptional |
| View own document audit | Yes | No | No | Yes, authorized scope |
| Manage users | No | No | No | Yes |
| Edit audit records | No | No | No | No |

---

# 4. FUNCTIONAL REQUIREMENTS

## 4.1 Registration

**FR-001:** The system shall allow users to register using:

- Full name.
- Username.
- Email address.
- Password.
- Confirm password.

**FR-002:** Email addresses must be unique.

**FR-003:** Usernames must be unique.

**FR-004:** Passwords must be hashed using Argon2id or bcrypt with an appropriate work factor.

**FR-005:** The system shall generate a cryptographically random email verification token.

**FR-006:** Verification tokens must be:
- Single-use.
- Time-limited.
- Stored as hashes.
- Invalidated after successful verification.

**FR-007:** Unverified users cannot access document APIs.

**FR-008:** Registration must not allow the user to select an administrator role.

## 4.2 Login

**FR-009:** Users shall log in using email or username and password.

**FR-010:** The backend shall verify the password hash.

**FR-011:** The backend shall create a revocable session.

**FR-012:** Authentication credentials must be stored in Secure, HttpOnly cookies.

**FR-013:** Failed logins must be audited.

**FR-014:** Rate limiting must prevent repeated password-guessing attempts.

**FR-015:** Logout must invalidate the active session.

**FR-016:** Disabled accounts must be refused access.

## 4.3 Upload Documents

**FR-017:** Authenticated, verified users can upload documents.

**FR-018:** Supported file extensions:

- PDF
- DOC
- DOCX
- TXT
- XLS
- XLSX
- PPT
- PPTX
- PNG
- JPG
- JPEG
- WEBP

**FR-019:** Maximum file size: 10 MB per file.

**FR-020:** The backend must validate:
- File extension.
- MIME type.
- File signature or magic bytes.
- File size.
- Empty file.
- Filename safety.

**FR-021:** Documents must be stored in a private Cloudflare R2 bucket.

**FR-022:** The document must be inaccessible to everyone except its owner immediately after upload.

**FR-023:** Every successful upload must create exactly one upload audit event.

**FR-024:** Failed uploads must not leave orphaned database records or publicly accessible files.

## 4.4 Document Metadata

Every document should contain:

- Original filename.
- Internal object-storage key.
- File extension.
- MIME type.
- File size.
- Owner ID.
- Upload timestamp.
- File checksum.
- Document status.
- Optional deletion timestamp.

The storage key must be generated by the backend. Never use the original filename as the object key.

## 4.5 Sharing

**FR-025:** Only document owners or authorized administrators can create sharing records.

**FR-026:** Owners can search registered users by:
- Email.
- Username.

**FR-027:** The owner selects:
- View.
- Download.

**FR-028:** A sharing record must contain:
- Document ID.
- Owner ID.
- Recipient ID.
- Permission.
- Sharing status.
- Created timestamp.
- Updated timestamp.

**FR-029:** Duplicate active sharing records must not be created.

**FR-030:** A document cannot be shared with its owner.

**FR-031:** A document cannot be shared with a disabled or unverified recipient.

**FR-032:** Changing permissions must be performed only by the owner or an authorized administrator.

**FR-033:** Every successful share or permission change must produce exactly one audit event.

## 4.6 Document Access

**FR-034:** Every document-access request must be checked by the backend.

**FR-035:** Access must be granted only if the requester is:
- The document owner; or
- A recipient with an active sharing record and sufficient permission.

**FR-036:** A recipient with view permission must not be able to call the original-file download endpoint successfully.

**FR-037:** A document ID must never act as an authorization credential.

**FR-038:** Document URLs must require authentication.

**FR-039:** No permanent public URLs or reusable signed URLs may be issued.

**FR-040:** Every preview and download request must check the current database state.

**FR-041:** Successful preview and download actions must be audited exactly once.

## 4.7 Revocation

**FR-042:** Only the owner or an authorized administrator can revoke sharing.

**FR-043:** Revocation must update the active sharing record in the database.

**FR-044:** The next document-access request from that recipient must be denied.

**FR-045:** Previously used document IDs and URLs must no longer provide access.

**FR-046:** Revocation must not rely on:
- Frontend state.
- Browser cache.
- Local storage.
- Previously generated permission tokens.
- Long-lived signed URLs.

**FR-047:** Every successful revocation must produce exactly one audit event.

## 4.8 Soft Deletion

**FR-048:** Owners can soft-delete their documents.

**FR-049:** Administrators may perform exceptional soft deletion with a mandatory reason.

**FR-050:** Soft deletion immediately blocks:
- Preview.
- Download.
- Sharing.
- Further recipient access.

**FR-051:** The document metadata and audit history must remain available to authorized investigators.

**FR-052:** Physical object deletion must be performed by a cleanup job after the configured retention period.

**FR-053:** Cleanup must be idempotent and must not delete audit records.

## 4.9 Audit Trail

**FR-054:** The system shall record all successful security-relevant actions.

**FR-055:** The system shall also record failed logins, denied document access, unauthorized attempts and administrative actions.

**FR-056:** Each audit event must contain:
- Event ID.
- Actor ID, if authenticated.
- Actor type.
- Action.
- Document ID, if applicable.
- Target user ID, if applicable.
- Timestamp.
- Outcome.
- Reason or contextual metadata, where appropriate.
- Previous hash.
- Current hash.

**FR-057:** Audit events must be append-only through application interfaces.

**FR-058:** No application endpoint may edit or delete an audit event.

**FR-059:** Audit integrity must be independently verifiable.

**FR-060:** External checkpoints must be created to detect modifications to the audit chain.

**FR-061:** Owners can inspect events relating to their documents.

**FR-062:** Administrators can inspect the permitted global security audit scope.

**FR-063:** Unauthorized users must not be able to inspect another owner's audit history.

---

# 5. NON-FUNCTIONAL REQUIREMENTS

| Requirement | Specification |
|---|---|
| Security | Server-side authorization on every protected request |
| Availability | Application should remain operational during normal deployment usage |
| Performance | Normal API requests should target sub-second response times |
| File size | Maximum 10 MB |
| Scalability | Database indexes and paginated lists |
| Reliability | Atomic database operations where required |
| Maintainability | Separate frontend, backend and services |
| Audit integrity | Cryptographic verification |
| Privacy | Private object storage |
| Compatibility | Modern desktop and mobile browsers |
| Accessibility | Labels, keyboard navigation and readable contrast |

Performance targets are engineering goals, not guarantees from free hosting providers.

---

# 6. SYSTEM ARCHITECTURE

## 6.1 High-Level Architecture

```text
                 USER
                  |
                  v
          REACT + VITE
             VERCEL
                  |
                  v
          EXPRESS BACKEND
              RENDER
                  |
       +----------+----------+
       |          |          |
       v          v          v
  AUTH SERVICE  DOCUMENT   AUDIT
                 SERVICE   SERVICE
       |          |          |
       +----------+----------+
                  |
                  v
             MONGODB ATLAS
                  |
          +-------+-------+
          |               |
          v               v
     DOCUMENT         AUDIT LOG
     METADATA         HASH CHAIN
          |
          v
      CLOUDFLARE R2
       PRIVATE BUCKET

                  |
                  v
       EXTERNAL AUDIT CHECKPOINT
       / RESTRICTED BACKUP STORAGE
```

## 6.2 Frontend

Technology:
- React.
- Vite.
- React Router.
- Axios or Fetch.
- Tailwind CSS.
- Lucide React.

Responsibilities:
- Display dashboards.
- Handle forms.
- Display documents.
- Allow authorized actions.
- Display errors and status messages.
- Display audit records.
- Send authenticated API requests.

The frontend must never be responsible for granting permissions.

## 6.3 Backend

Technology:
- Node.js.
- Express.js.
- Mongoose.
- JWT.
- Argon2id or bcrypt.
- Cloudflare R2 S3-compatible SDK.
- Cryptographic hashing.

Responsibilities:
- Authentication.
- Authorization.
- File validation.
- File storage.
- Document sharing.
- Permission checks.
- Revocation.
- Audit recording.
- Administration.

## 6.4 Recommended Backend Architecture

Use modular services.

```text
server/
│
├── src/
│   ├── config/
│   │   ├── database.js
│   │   ├── storage.js
│   │   └── environment.js
│   │
│   ├── models/
│   │   ├── User.js
│   │   ├── Session.js
│   │   ├── Document.js
│   │   ├── Share.js
│   │   ├── AuditEvent.js
│   │   └── AuditHead.js
│   │
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── document.controller.js
│   │   ├── share.controller.js
│   │   ├── audit.controller.js
│   │   └── admin.controller.js
│   │
│   ├── services/
│   │   ├── auth.service.js
│   │   ├── document.service.js
│   │   ├── storage.service.js
│   │   ├── permission.service.js
│   │   ├── audit.service.js
│   │   ├── email.service.js
│   │   └── cleanup.service.js
│   │
│   ├── middleware/
│   │   ├── authenticate.js
│   │   ├── requireVerified.js
│   │   ├── requireAdmin.js
│   │   ├── authorizeDocument.js
│   │   ├── csrf.js
│   │   ├── rateLimit.js
│   │   └── errorHandler.js
│   │
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── document.routes.js
│   │   ├── share.routes.js
│   │   ├── audit.routes.js
│   │   └── admin.routes.js
│   │
│   ├── utils/
│   │   ├── fileValidation.js
│   │   ├── token.js
│   │   └── auditHash.js
│   │
│   ├── tests/
│   │
│   └── app.js
│
└── package.json
```

Keep authorization logic inside reusable backend services and middleware, not scattered across UI components.

---

# 7. DATABASE DESIGN

MongoDB Atlas is the primary persistent database.

The application should use MongoDB transactions for operations that require atomic document and audit updates. Use an Atlas deployment supporting transactions.

## 7.1 Users Collection

```javascript
{
  _id: ObjectId,

  fullName: String,
  username: String,
  email: String,

  passwordHash: String,

  accountRole: "user" | "admin",

  emailVerified: Boolean,
  verificationTokenHash: String,
  verificationExpiresAt: Date,

  accountStatus: "active" | "disabled",

  createdAt: Date,
  updatedAt: Date
}
```

Indexes:
- Unique normalized email.
- Unique normalized username.

Never store plaintext passwords or verification tokens.

## 7.2 Sessions Collection

```javascript
{
  _id: ObjectId,
  userId: ObjectId,

  refreshTokenHash: String,

  status: "active" | "revoked",

  createdAt: Date,
  expiresAt: Date,
  revokedAt: Date
}
```

Indexes:
- userId.
- Session expiration.
- Active session lookup.

The access JWT must contain a session identifier. Every authenticated request must verify that the session is still active.

## 7.3 Documents Collection

```javascript
{
  _id: ObjectId,

  ownerId: ObjectId,

  originalName: String,
  storageKey: String,

  extension: String,
  mimeType: String,

  fileSize: Number,
  checksum: String,

  status: "active" | "deleted",

  uploadedAt: Date,
  deletedAt: Date,

  createdAt: Date,
  updatedAt: Date
}
```

Indexes:
- ownerId.
- status.
- uploadedAt.
- ownerId + status.

The storage key must be private and generated by the backend.

## 7.4 Shares Collection

```javascript
{
  _id: ObjectId,

  documentId: ObjectId,
  ownerId: ObjectId,
  recipientId: ObjectId,

  permission: "view" | "download",

  status: "active" | "revoked",

  createdAt: Date,
  updatedAt: Date,
  revokedAt: Date
}
```

Indexes:
- documentId + recipientId.
- recipientId + status.
- ownerId + documentId.
- Unique active relationship or transactional duplicate prevention.

The server must never trust a client-supplied ownerId when creating a share. It must obtain the owner from the actual document.

## 7.5 Audit Events Collection

```javascript
{
  _id: ObjectId,

  eventId: String,
  sequence: Number,

  actorId: ObjectId,
  actorType: String,

  action: String,

  documentId: ObjectId,
  targetUserId: ObjectId,

  outcome: "success" | "failure" | "denied",

  reason: String,

  timestamp: Date,

  previousHash: String,
  currentHash: String,

  metadata: Object
}
```

For login events, documentId may be null.

Audit metadata must not contain passwords, JWTs, cookies, verification tokens or sensitive document contents.

Indexes:
- Unique eventId.
- Unique sequence.
- documentId + timestamp.
- actorId + timestamp.
- timestamp.

## 7.6 Audit Head Collection

```javascript
{
  _id: "main-audit-chain",

  latestSequence: Number,
  latestHash: String,

  updatedAt: Date
}
```

This collection maintains the current chain position.

All updates must be coordinated through transactions and atomic sequence allocation.

## 7.7 Database Relationships

```text
USER
 |
 +------ owns ------> DOCUMENT
 |
 +------ receives --> SHARE
                         |
                         +---- DOCUMENT
                         |
                         +---- RECIPIENT USER

USER / ADMIN
 |
 +------ performs ---> AUDIT EVENT
                            |
                            +---- DOCUMENT (optional)
```

## 7.8 Important Database Rules

1. A document's ownerId is immutable after creation.
2. A sharing record cannot override document ownership.
3. A revoked share cannot authorize access.
4. A deleted document cannot be accessed.
5. Audit events cannot be updated or deleted through application APIs.
6. Unique indexes must prevent duplicate active shares and duplicate audit sequences.
7. Sensitive records must not be returned directly through unrestricted Mongoose queries.

---

# 8. AUTHENTICATION ARCHITECTURE

## 8.1 Authentication Strategy

Use:
- Password hashing.
- Short-lived signed JWT access tokens.
- Secure HttpOnly cookies.
- Database-backed session records.
- Hashed refresh tokens.
- Session revocation.

A JWT alone is not sufficient for immediate session invalidation.

Every protected request must validate:
1. JWT signature.
2. JWT expiration.
3. Session ID.
4. Session status.
5. User account status.
6. Email verification status, where required.

## 8.2 Cookie Configuration

Recommended configuration:

```javascript
{
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/"
}
```

For the Vercel/Render deployment, prefer a same-origin API proxy through Vercel or custom frontend/backend domains sharing the same site. If cross-site cookies are unavoidable, configure Secure and SameSite=None, credentialed CORS, exact allowed origins and CSRF protection. Do not use wildcard origins with credentials.

## 8.3 CSRF Protection

Use:
- CSRF token validation for state-changing requests.
- Origin and Referer validation.
- Strict CORS allowlist.
- Secure cookie settings.

## 8.4 Authentication Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/register | Register user |
| POST | /api/auth/verify-email | Verify email |
| POST | /api/auth/resend-verification | Resend verification |
| POST | /api/auth/login | Login |
| POST | /api/auth/refresh | Refresh session |
| POST | /api/auth/logout | Logout |
| GET | /api/auth/me | Current user |

All authentication failures must produce safe, non-revealing error messages.

---

# 9. FILE STORAGE AND DOCUMENT ACCESS

## 9.1 Storage Provider

Recommended provider: Cloudflare R2.

Configuration:
- Private bucket.
- No public bucket access.
- S3-compatible API.
- Server-side credentials.
- Generated storage keys.
- Backend-controlled retrieval.

Verify current free-tier quotas, request limits, storage charges and deployment compatibility before production use.

## 9.2 Upload Workflow

```text
User selects file
       |
       v
Frontend sends multipart request
       |
       v
Backend authenticates user
       |
       v
Checks email verification
       |
       v
Validates file and size
       |
       v
Calculates checksum
       |
       v
Uploads to private R2
       |
       v
Creates MongoDB document
       |
       v
Creates upload audit event
       |
       v
Returns document metadata
```

If the database transaction fails after the object is uploaded, the backend must attempt compensating object deletion and record/reconcile any cleanup failure.

## 9.3 Secure Upload Validation

Validate:
- Extension allowlist.
- MIME allowlist.
- Magic bytes.
- Actual byte size.
- Filename normalization.
- Empty-file rejection.
- Malformed file rejection where practical.

Additional protections:
- Random object-storage keys.
- No executable uploads.
- No direct filesystem path usage.
- Antivirus scanning where feasible.
- Isolated document processing.
- No inline rendering of untrusted HTML.

Do not trust the browser's Content-Type header.

## 9.4 Preview Architecture

Preview must not expose the original object-storage URL.

Recommended preview strategy:

| Format | Preview approach |
|---|---|
| PDF | Authenticated PDF streaming |
| PNG/JPG/JPEG/WEBP | Authenticated image streaming |
| TXT | Safely encoded text preview |
| DOC/DOCX | Isolated conversion to PDF |
| XLS/XLSX | Isolated conversion or restricted preview |
| PPT/PPTX | Isolated conversion to PDF |

For Office documents, a conversion worker using LibreOffice may be used in an isolated environment with:
- No network access.
- CPU and memory limits.
- Execution time limits.
- Temporary-file cleanup.
- No access to application secrets.

If conversion cannot be implemented safely within the four-day deadline, unsupported Office preview must return a clear restricted-preview message. Do not silently provide an original-file download to view-only users.

The project must document which preview formats are actually supported at deployment.

## 9.5 Secure Download

The backend must:

1. Authenticate the requester.
2. Verify the account is active.
3. Retrieve the document.
4. Reject deleted documents.
5. Check whether requester is owner or active recipient.
6. Check permission level.
7. Stream the private object.
8. Write exactly one successful download audit event.

Use safe Content-Disposition headers and prevent browser content sniffing.

## 9.6 No Public URLs

Never:
- Make the bucket public.
- Store permanent public links in MongoDB.
- Return object-storage credentials.
- Issue long-lived signed URLs.
- Use the document ID as a secret.
- Serve files directly from an unrestricted static directory.

---

# 10. AUTHORIZATION ENGINE

This is the most important module in TrustVault.

All authorization decisions must happen on the backend.

## 10.1 Central Authorization Function

Implement a reusable service:

```javascript
authorizeDocumentAccess({
  user,
  document,
  requiredPermission
});
```

The function should:

1. Confirm the authenticated user.
2. Confirm the account is active and verified.
3. Confirm the document exists.
4. Confirm document status is active.
5. Check ownership.
6. If not owner, retrieve the current sharing record.
7. Confirm sharing status is active.
8. Verify permission.
9. Return allow or deny.

Never accept a client-supplied permission value as proof of access.

## 10.2 Authorization Rules

```text
IF account is inactive:
    DENY

IF account is unverified:
    DENY

IF document does not exist:
    DENY

IF document is deleted:
    DENY

IF requester is owner:
    ALLOW owner operation

ELSE:
    Find current share record

    IF share does not exist:
        DENY

    IF share is revoked:
        DENY

    IF requested action is preview:
        ALLOW view OR download

    IF requested action is download:
        ALLOW download only

    OTHERWISE:
        DENY
```

Administrative exceptions must be handled separately and explicitly.

## 10.3 G1 — Prevent Unauthorized Access

Test against:
- Guessing ObjectIds.
- Changing URL parameters.
- Changing request body IDs.
- Direct API calls.
- Reusing another user's links.
- Calling preview endpoints.
- Calling download endpoints.
- Accessing deleted documents.

A frontend button being hidden is never sufficient.

## 10.4 G2 — Immediate Revocation

After revocation:
- All future requests must be denied.
- Old document IDs must not work.
- Old preview URLs must not work.
- Old download URLs must not work.
- Any share token, if one is introduced later, must be checked against the current database state.

No permission decision should be cached beyond the request.

Important limitation: bytes already delivered before revocation cannot be recalled. The guarantee applies to subsequent requests and any still-active streaming session must be terminated where technically possible.

## 10.5 G3 — Permission Enforcement

View permission:
- Preview only.
- Original download denied.

Download permission:
- Preview allowed.
- Original download allowed.

Owner:
- Full access to their own active document.

Admin:
- No automatic content access.

## 10.6 G4 — Owner-Only Controls

For every share, revoke or delete request:

```javascript
if (!document.ownerId.equals(req.user.id)) {
  throw new ForbiddenError();
}
```

An administrator may use a separate explicit exceptional-action path with mandatory reason and audit recording.

Never merge owner authorization and administrator authorization into a broad bypass that silently allows every admin request.

---

# 11. IMMEDIATE REVOCATION DESIGN

## 11.1 Revocation Workflow

```text
Owner selects recipient
       |
       v
Owner clicks Revoke
       |
       v
Backend authenticates owner
       |
       v
Backend checks document ownership
       |
       v
Backend checks active share
       |
       v
Transaction begins
       |
       v
Share status = revoked
       |
       v
Audit event created
       |
       v
Transaction commits
       |
       v
Subsequent recipient requests denied
```

## 11.2 Concurrency Considerations

Revocation and document delivery may occur concurrently.

Use a clearly defined authorization linearization point.

The backend must perform the current permission check immediately before beginning delivery, and where streaming is involved, monitor revocation during the stream and terminate it when practical.

Do not claim that an already completed download can be undone.

## 11.3 Revocation Acceptance Test

1. Owner uploads a file.
2. Owner shares it with User B.
3. User B downloads or previews successfully according to permission.
4. Owner revokes User B.
5. User B repeats the same API request.
6. Backend denies the request.
7. User B tries the same URL in a new browser session.
8. Backend denies the request.
9. Audit trail contains the successful revocation and relevant access attempts.

---

# 12. AUDIT TRAIL ARCHITECTURE

## 12.1 Objective

The audit trail must provide a verifiable record of security activity.

It must not be editable or deletable through application interfaces.

## 12.2 Required Events

| Event | Required data |
|---|---|
| Registration | Actor, timestamp, outcome |
| Email verification | Actor, timestamp, outcome |
| Successful login | Actor, timestamp |
| Failed login | Submitted account identifier where safe, timestamp, outcome |
| Upload | Actor, document, timestamp |
| Share | Owner, document, recipient, permission, timestamp |
| Permission change | Actor, document, recipient, old/new permission |
| Revoke | Actor, document, recipient, timestamp |
| View | Actor, document, timestamp |
| Download | Actor, document, timestamp |
| Delete | Actor, document, timestamp |
| Denied access | Actor if known, document if known, timestamp |
| Admin action | Admin, target, reason, timestamp |

A denied request may not have a valid document, so documentId can be null.

## 12.3 Hash Chain

Each event includes the previous event's hash.

Conceptually:

```text
Event 1 -> Hash 1
              |
              v
Event 2 -> Hash 2
              |
              v
Event 3 -> Hash 3
              |
              v
Event 4 -> Hash 4
```

Formula:

H(n) = SHA256(H(n-1) + CanonicalEvent(n))

The genesis event uses a predefined initial hash.

Use deterministic canonical serialization, such as a defined JSON canonicalization scheme, before hashing.

Include at least:
- Sequence.
- Event ID.
- Actor.
- Action.
- Document ID.
- Target user.
- Outcome.
- Reason.
- Timestamp.
- Previous hash.

Do not hash an object whose property order or timestamp representation can change between verification runs.

## 12.4 Atomic Audit Writes

The database transaction should:

1. Read the current audit head.
2. Allocate the next sequence.
3. Construct the event.
4. Calculate its hash.
5. Insert the audit event.
6. Update the audit head.
7. Commit.

Use transaction retry handling and unique indexes.

For a security-sensitive action, the state change and audit event must commit together.

This requires MongoDB transaction support.

If audit persistence fails, the corresponding sensitive state change must not be reported as successful.

For file streaming, create an auditable access event before delivering content, then update a separate delivery outcome if streaming fails. Define the exact event semantics so retries do not produce duplicate logical events.

## 12.5 Exactly-Once Event Semantics

Exactly-once behavior is difficult across database and external systems.

Implement:
- A unique event ID for every logical operation.
- Idempotency keys for retryable client operations.
- Unique event indexes.
- Atomic database state changes and event creation.
- Transaction retry handling.
- Separate external checkpoint delivery.

An external checkpoint failure must not create duplicate application audit events.

## 12.6 External Checkpoints

Recommended approach:

- Maintain the primary audit chain in MongoDB.
- Periodically generate signed checkpoints.
- Store checkpoints in a separate restricted storage location.
- Use unique, sequence-based checkpoint keys.
- Restrict application credentials to creating checkpoint objects.
- Keep verification keys outside the ordinary application database.
- Provide an integrity verification command.

Cloudflare R2 may be used for the checkpoint destination if separate credentials and independent restrictions are configured. For stronger retention guarantees, use a storage service with documented immutable/Object Lock capabilities.

Important limitation: ordinary hash chaining alone cannot prevent a sufficiently privileged attacker from rewriting the entire chain. External independently retained checkpoints and protected signing keys make such rewriting detectable.

## 12.7 Audit Verification

Create a verification script:

```text
1. Load genesis hash.
2. Load audit records in sequence order.
3. Verify sequence continuity.
4. Verify previousHash linkage.
5. Recalculate each event hash.
6. Compare with stored currentHash.
7. Compare final hash with audit head.
8. Compare checkpoint with external backup.
9. Report PASS or FAIL.
```

No normal user or administrator API should provide update or delete functionality for audit records.

---

# 13. API SPECIFICATION

All endpoints must use centralized error handling.

## 13.1 Authentication APIs

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/auth/register | Public |
| POST | /api/auth/verify-email | Public, token-based |
| POST | /api/auth/resend-verification | Public, rate-limited |
| POST | /api/auth/login | Public |
| POST | /api/auth/refresh | Valid refresh session |
| POST | /api/auth/logout | Authenticated |
| GET | /api/auth/me | Authenticated |

## 13.2 User APIs

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/users/search?q= | Verified user |
| GET | /api/users/me | Authenticated |
| PATCH | /api/users/me | Authenticated |

User search must return minimal information and must not disclose passwords, sessions or sensitive metadata.

## 13.3 Document APIs

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/documents | Verified user |
| GET | /api/documents/owned | Owner |
| GET | /api/documents/shared | Recipient |
| GET | /api/documents/:id | Owner or active recipient |
| GET | /api/documents/:id/preview | Owner or active recipient |
| GET | /api/documents/:id/download | Owner or download recipient |
| DELETE | /api/documents/:id | Owner |

## 13.4 Sharing APIs

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/documents/:id/shares | Owner |
| GET | /api/documents/:id/shares | Owner |
| PATCH | /api/documents/:id/shares/:shareId | Owner |
| DELETE | /api/documents/:id/shares/:shareId | Owner |

The server must verify that shareId belongs to the requested document and that the requester owns that document.

## 13.5 Audit APIs

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/audit/my-documents | Owner |
| GET | /api/audit/documents/:id | Owner |
| GET | /api/admin/audit | Admin |
| GET | /api/admin/audit/verify | Admin or trusted operator |

There must be no application-facing audit update or delete endpoints.

## 13.6 Admin APIs

| Method | Endpoint | Access |
|---|---|---|
| GET | /api/admin/users | Admin |
| PATCH | /api/admin/users/:id/status | Admin |
| POST | /api/admin/documents/:id/share | Admin with reason |
| POST | /api/admin/documents/:id/revoke | Admin with reason |
| POST | /api/admin/documents/:id/delete | Admin with reason |

Admin endpoints must use a separate authorization path and mandatory reason validation.

## 13.7 Standard API Responses

Success:

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

Error:

```json
{
  "success": false,
  "message": "You do not have permission to access this resource",
  "code": "FORBIDDEN"
}
```

Recommended HTTP status codes:

| Status | Meaning |
|---|---|
| 200 | Success |
| 201 | Created |
| 400 | Invalid input |
| 401 | Authentication required |
| 403 | Insufficient permission |
| 404 | Resource unavailable |
| 409 | Conflict |
| 413 | File too large |
| 415 | Unsupported file type |
| 429 | Rate limited |
| 500 | Internal server error |

For unauthorized document access, use a consistent denial policy, potentially returning 404 to reduce resource enumeration.

---

# 14. FRONTEND REQUIREMENTS AND UI/UX

## 14.1 Design Direction

Create a professional enterprise SaaS dashboard.

Design characteristics:
- Clean white or light-neutral surfaces.
- Deep navy text.
- Restrained blue or teal accents.
- Clear status indicators.
- Consistent spacing.
- Rounded cards.
- Responsive layouts.
- Accessible contrast.
- Minimal animations.

Do not make the interface unnecessarily complicated.

## 14.2 Public Pages

### Landing Page

Components:
- Logo.
- Product introduction.
- Security highlights.
- Feature overview.
- Login button.
- Register button.
- Footer.

### Registration Page

Fields:
- Full name.
- Username.
- Email.
- Password.
- Confirm password.

### Login Page

Fields:
- Email or username.
- Password.

### Verification Page

Displays:
- Verification status.
- Resend verification option.
- Login navigation.

## 14.3 User Dashboard

Display:
- Total owned documents.
- Documents shared with the user.
- Active shares.
- Recent uploads.
- Recent document activity.

## 14.4 My Documents

Features:
- Document list.
- File name.
- File type.
- File size.
- Upload date.
- Sharing status.
- Preview action.
- Download action where permitted.
- Share management.
- Delete action.

## 14.5 Shared With Me

Features:
- Document name.
- Owner.
- Permission.
- Date shared.
- Access status.
- Preview action.
- Download action if allowed.

## 14.6 Upload Interface

Features:
- File selection.
- Drag and drop.
- Allowed file-type display.
- 10 MB limit.
- Upload progress.
- Validation errors.
- Upload success notification.

## 14.7 Sharing Modal

Fields:
- Recipient email or username search.
- Permission selection.
- Share button.

Display:
- Existing recipients.
- Current permissions.
- Change permission.
- Revoke access.

## 14.8 Audit Dashboard

Display:
- Timestamp.
- Actor.
- Action.
- Document.
- Outcome.
- Event sequence.
- Hash verification status.

Provide filters:
- Date.
- Actor.
- Action.
- Document.
- Outcome.

Never expose another owner's document audit records to an ordinary user.

## 14.9 Admin Dashboard

Display:
- Total users.
- Active users.
- Disabled users.
- Recent security events.
- Failed login attempts.
- Denied document requests.
- Audit verification status.

Administrative operations must require confirmation and a reason.

## 14.10 Responsive Design

Desktop:
- Sidebar navigation.
- Main dashboard.
- Top navigation.

Tablet:
- Collapsible sidebar.
- Responsive card layout.

Mobile:
- Compact navigation.
- Stacked cards.
- Mobile-friendly forms.
- Readable audit lists.

---

# 15. THREAT MODEL

This section identifies how an attacker may attempt to reach confidential documents or manipulate the system.

## 15.1 Threat Scenarios

| Threat | Attack attempt | Protection |
|---|---|---|
| IDOR | Change document ID | Server-side ownership/share check |
| Unauthorized download | Call API directly | Backend permission enforcement |
| Revoked access | Reuse old URL | Current database permission check |
| View-to-download escalation | Call download endpoint | Permission-specific authorization |
| Admin abuse | Access document contents | No default admin content access |
| File spoofing | Upload malicious file with fake extension | MIME and signature validation |
| Public object exposure | Guess storage URL | Private bucket |
| Session theft | Reuse stolen session | Secure cookies, expiration and revocation |
| CSRF | Trigger unwanted actions | CSRF protection and origin validation |
| Brute force | Repeated login attempts | Rate limiting |
| Audit modification | Change existing event | Append-only APIs and hash chain |
| Audit deletion | Remove event | Restricted credentials and external checkpoints |
| Concurrent access | Race revocation and download | Reauthorization and stream cancellation |
| User enumeration | Search registered accounts | Rate limiting and minimal responses |
| Malicious preview | Exploit document converter | Isolated conversion process |
| Account takeover | Password guessing | Strong password hashing and rate limits |

## 15.2 Security Principles

1. Deny by default.
2. Least privilege.
3. Validate every request.
4. Trust no client-provided ownership data.
5. Never expose storage credentials.
6. Separate authentication from authorization.
7. Recheck permission before file delivery.
8. Keep security events auditable.
9. Avoid long-lived authorization decisions.
10. Treat every uploaded document as untrusted input.

---

# 16. EDGE CASES AND FAILURE HANDLING

## 16.1 Registration Edge Cases

| Scenario | Expected behavior |
|---|---|
| Duplicate email | Reject registration |
| Duplicate username | Reject registration |
| Weak password | Reject with validation message |
| Invalid email | Reject |
| Expired verification token | Require a new token |
| Reused verification token | Reject |
| Unverified login | Block document access |
| Disabled account | Reject authentication |

## 16.2 Upload Edge Cases

| Scenario | Expected behavior |
|---|---|
| File exceeds 10 MB | Reject with 413 |
| Unsupported extension | Reject |
| Fake MIME type | Reject if signature does not match |
| Empty file | Reject |
| Duplicate filename | Allow using separate storage key |
| Duplicate file contents | Allow unless optional deduplication is implemented |
| R2 unavailable | Fail safely |
| Database failure | Attempt object cleanup |
| User logout during upload | Do not create an unauthorized document record |
| Malformed document | Reject or mark unavailable for preview |

## 16.3 Sharing Edge Cases

| Scenario | Expected behavior |
|---|---|
| Share with self | Reject |
| Unknown email | Reject |
| Unverified recipient | Reject |
| Disabled recipient | Reject |
| Duplicate active share | Update existing share or reject duplicate |
| Share another owner's document | 403 |
| Invalid permission | 400 |
| Share deleted document | Reject |
| Change permission after revocation | Require explicit re-sharing |

## 16.4 Access Edge Cases

| Scenario | Expected behavior |
|---|---|
| Guess document ID | Deny |
| Access using old URL | Deny if unauthorized |
| View user downloads original | Deny |
| Recipient loses account status | Deny |
| Document deleted | Deny |
| Share revoked | Deny |
| Storage object missing | Return safe error and log failure |
| Database unavailable | Fail closed |
| Preview endpoint called directly | Perform complete authorization |
| Download endpoint called directly | Perform complete authorization |

## 16.5 Audit Edge Cases

| Scenario | Expected behavior |
|---|---|
| Duplicate event retry | Idempotency prevents duplicate logical event |
| Concurrent audit writes | Unique ordered sequence |
| Audit insertion fails | Sensitive database action rolls back |
| Hash mismatch | Verification reports failure |
| Event deleted externally | Checkpoint comparison detects discrepancy |
| Checkpoint storage unavailable | Queue and retry without losing committed audit events |
| Invalid actor | Record anonymous actor where applicable |
| Missing document ID | Allow null for unrelated events |
| Admin attempts modification | Reject and record security attempt where possible |

## 16.6 Network and Deployment Edge Cases

- MongoDB connection lost.
- R2 unavailable.
- Render cold start.
- Frontend/backend CORS mismatch.
- Cookie not sent by browser.
- Email provider unavailable.
- Request timeout.
- Duplicate request after retry.
- Deployment restart during upload.
- Deployment restart during audit checkpoint generation.

All these scenarios must fail safely.

---

# 17. TESTING STRATEGY

Testing is a core deliverable, not a final optional task.

## 17.1 Testing Tools

Recommended:
- Vitest or Jest.
- Supertest.
- Playwright.
- MongoDB test database.
- Mocked R2 integration for unit tests.
- Separate test R2 bucket for integration tests.

Use the actual deployed environment for final security verification.

## 17.2 Unit Tests

Test:
- Password hashing.
- Token generation.
- Email verification.
- File validation.
- Permission calculations.
- Ownership checks.
- Audit hash generation.
- Audit chain verification.
- Admin reason validation.

## 17.3 API Integration Tests

Test:
- Registration.
- Verification.
- Login.
- Logout.
- Upload.
- Share.
- Preview.
- Download.
- Permission changes.
- Revocation.
- Soft deletion.
- Audit access.
- Admin operations.

## 17.4 G1 Security Test Matrix

| ID | Attack | Expected result |
|---|---|---|
| G1-01 | User B requests User A's document ID | Denied |
| G1-02 | User B changes URL document ID | Denied |
| G1-03 | User B calls API directly | Denied |
| G1-04 | User B requests private storage key | No access |
| G1-05 | User B requests unshared preview | Denied |
| G1-06 | User B requests unshared download | Denied |
| G1-07 | Unverified account requests document | Denied |
| G1-08 | Disabled account requests document | Denied |

## 17.5 G2 Revocation Test Matrix

| ID | Attack | Expected result |
|---|---|---|
| G2-01 | Reuse document URL after revocation | Denied |
| G2-02 | Repeat previous preview request | Denied |
| G2-03 | Repeat previous download request | Denied |
| G2-04 | Use old share identifier | Denied |
| G2-05 | Reuse old session after account disablement | Denied |
| G2-06 | Request after soft deletion | Denied |

## 17.6 G3 Permission Test Matrix

| ID | Test | Expected result |
|---|---|---|
| G3-01 | View recipient opens preview | Allowed |
| G3-02 | View recipient downloads original | Denied |
| G3-03 | Download recipient opens preview | Allowed |
| G3-04 | Download recipient downloads original | Allowed |
| G3-05 | Recipient tries changing permission | Denied |
| G3-06 | Recipient attempts sharing | Denied |

## 17.7 G4 Ownership Test Matrix

| ID | Test | Expected result |
|---|---|---|
| G4-01 | Owner shares own document | Allowed |
| G4-02 | Non-owner shares another document | Denied |
| G4-03 | Non-owner revokes another share | Denied |
| G4-04 | Non-owner deletes another document | Denied |
| G4-05 | Admin exceptional operation without reason | Denied |
| G4-06 | Admin exceptional operation with reason | Allowed and audited |
| G4-07 | Admin attempts document preview | Denied |

## 17.8 G5 Audit Test Matrix

| ID | Test | Expected result |
|---|---|---|
| G5-01 | Successful upload | Exactly one event |
| G5-02 | Successful share | Exactly one event |
| G5-03 | Successful revoke | Exactly one event |
| G5-04 | Successful preview | Exactly one event |
| G5-05 | Successful download | Exactly one event |
| G5-06 | Successful login | Exactly one event |
| G5-07 | Failed login | Exactly one event |
| G5-08 | Unauthorized attempt | Audit event |
| G5-09 | Modify stored event | Integrity failure detected |
| G5-10 | Delete event | Integrity failure detected |
| G5-11 | Reorder events | Sequence/hash verification fails |
| G5-12 | Alter audit head | Checkpoint verification fails |

## 17.9 End-to-End Test Scenario

Create three accounts:

- Alice — Owner.
- Bob — Recipient.
- Charlie — Unauthorized user.

Test:

1. Alice registers and verifies her account.
2. Bob registers and verifies his account.
3. Charlie registers and verifies his account.
4. Alice uploads a confidential PDF.
5. Bob attempts access before sharing.
6. Verify Bob is denied.
7. Alice shares with Bob using view permission.
8. Bob opens the preview.
9. Bob attempts to download.
10. Verify download is denied.
11. Alice changes permission to download.
12. Bob downloads successfully.
13. Alice revokes Bob's access.
14. Bob tries the previous document URL.
15. Verify access is denied.
16. Charlie attempts the same document URL.
17. Verify access is denied.
18. Alice checks her audit trail.
19. Admin checks security events.
20. Run audit-chain verification.

This test must pass before submission.

## 17.10 Deployment Security Testing

After deployment:

- Open the site in an incognito window.
- Register independent accounts.
- Test with different browser sessions.
- Call APIs directly.
- Change document IDs.
- Reuse previous URLs.
- Test permission changes.
- Test revocation.
- Test audit verification.

A working UI is not proof of a secure backend.

---

# 18. ERROR HANDLING

Use centralized error middleware.

Examples:

| Error | Response |
|---|---|
| Invalid credentials | Invalid email or password |
| Email not verified | Verify your email first |
| Session expired | Please log in again |
| Access denied | You cannot access this document |
| File too large | Maximum upload size is 10 MB |
| Unsupported file | This file type is not supported |
| Revoked sharing | Access is no longer available |
| Deleted document | Document is unavailable |
| Storage error | Document service temporarily unavailable |
| Audit failure | Security operation could not be completed |

Never expose:
- Stack traces.
- Database connection strings.
- Object-storage credentials.
- JWT secrets.
- Internal filesystem paths.
- Password hashes.

---

# 19. DEVELOPMENT ENVIRONMENT AND CONFIGURATION

## 19.1 Recommended Repository Structure

```text
trustvault/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── services/
│   │   ├── utils/
│   │   └── App.jsx
│   └── package.json
│
├── server/
│   ├── src/
│   └── package.json
│
├── docs/
│
├── tests/
│
├── THREATS.md
├── PROMPTS.md
├── README.md
├── .gitignore
└── package.json
```

## 19.2 Backend Environment Variables

```env
NODE_ENV=development
PORT=5000

MONGODB_URI=

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=

CLIENT_URL=
API_BASE_URL=

R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_ENDPOINT=

EMAIL_HOST=
EMAIL_PORT=
EMAIL_USER=
EMAIL_PASSWORD=
EMAIL_FROM=

AUDIT_SIGNING_PRIVATE_KEY=
AUDIT_SIGNING_PUBLIC_KEY=

AUDIT_CHECKPOINT_BUCKET=
```

All secrets must be stored in deployment environment variables.

Never commit `.env` files.

## 19.3 Frontend Environment Variables

```env
VITE_API_BASE_URL=
```

Only non-secret configuration may use the VITE_ prefix.

Never put API secrets, storage credentials or JWT secrets in frontend environment variables.

## 19.4 Git Requirements

- Create a private repository.
- Commit frequently.
- Use meaningful commit messages.
- Never commit credentials.
- Never fake commit history.
- Keep PROMPTS.md updated.
- Make the repository public only after the deadline, as required.

Example commits:

```text
chore: initialize trustvault project
feat: implement user registration
feat: add email verification
feat: implement secure login
feat: add private document upload
feat: implement server-side authorization
feat: add document sharing permissions
feat: implement immediate revocation
feat: add tamper-evident audit logging
test: add security authorization tests
docs: add threat model and setup guide
```

---

# 20. DEPLOYMENT PLAN

## 20.1 Frontend — Vercel

Deploy the React application to Vercel.

Requirements:
- Production build succeeds.
- SPA routing works.
- Environment variables are configured.
- API requests reach the backend.
- Cookies are configured correctly.

## 20.2 Backend — Render

Deploy Express to Render.

Requirements:
- Correct Node version.
- Start command configured.
- Production environment variables added.
- MongoDB connection established.
- R2 connection established.
- Health endpoint available.
- Secure error handling enabled.

Render free-tier services may sleep or have usage restrictions. Verify current deployment limits and ensure that the application can recover correctly after a restart.

## 20.3 MongoDB Atlas

Requirements:
- Production database.
- Restricted database user.
- Strong password.
- Network access restricted where practical.
- Transaction support.
- Proper indexes.
- No exposed database credentials.

## 20.4 Cloudflare R2

Requirements:
- Private bucket.
- Restricted API credentials.
- No public access.
- Separate production and test buckets.
- Generated storage keys.
- Object cleanup process.

## 20.5 Deployment Verification

Before submission:

- [ ] Frontend opens publicly.
- [ ] Backend health check succeeds.
- [ ] Registration works.
- [ ] Email verification works.
- [ ] Login works.
- [ ] Upload works.
- [ ] Private storage works.
- [ ] Sharing works.
- [ ] Preview works for supported formats.
- [ ] Download permissions work.
- [ ] Revocation works immediately.
- [ ] Admin restrictions work.
- [ ] Audit records are created.
- [ ] Audit verification succeeds.
- [ ] No secret is exposed in frontend code.

---

# 21. FOUR-DAY IMPLEMENTATION ROADMAP

This schedule is designed to prioritize working security controls before visual polish.

## DAY 1 — FOUNDATION AND AUTHENTICATION

**Objective:** Build the application foundation and private document upload.

Tasks:

1. Create GitHub repository.
2. Create React + Vite frontend.
3. Create Express backend.
4. Configure MongoDB Atlas.
5. Configure Cloudflare R2.
6. Create user schema.
7. Implement registration.
8. Implement email verification.
9. Implement login.
10. Implement secure cookies and sessions.
11. Implement logout.
12. Create document schema.
13. Implement private upload.
14. Test upload restrictions.

Deliverables:
- Working registration.
- Working login.
- Verified user accounts.
- Private document upload.
- Database connection.
- Initial UI.

## DAY 2 — CORE SECURITY AND DOCUMENT SHARING

**Objective:** Implement G1, G2, G3 and G4.

Tasks:

1. Implement central authorization service.
2. Implement owner verification.
3. Implement recipient search.
4. Implement document sharing.
5. Implement view permission.
6. Implement download permission.
7. Implement authenticated preview.
8. Implement secure download.
9. Implement revocation.
10. Implement soft deletion.
11. Implement admin exceptional operations.
12. Test IDOR and direct API access.
13. Test old URLs after revocation.

Deliverables:
- Complete sharing workflow.
- Server-side permission checks.
- Immediate revocation.
- Owner-only operations.
- Admin restrictions.
- Security integration tests.

## DAY 3 — AUDIT SYSTEM AND FRONTEND

**Objective:** Implement G5 and complete application workflows.

Tasks:

1. Implement audit event schema.
2. Implement hash calculation.
3. Implement hash chaining.
4. Implement atomic audit writes.
5. Implement external checkpoints.
6. Implement audit verification.
7. Implement audit filtering.
8. Build owner dashboard.
9. Build recipient dashboard.
10. Build document management.
11. Build sharing modal.
12. Build admin dashboard.
13. Add loading states and error handling.
14. Test audit completeness.

Deliverables:
- Tamper-evident audit trail.
- External checkpoint mechanism.
- Owner dashboard.
- Recipient dashboard.
- Admin dashboard.
- Working end-to-end flows.

## DAY 4 — TESTING, DEPLOYMENT AND SUBMISSION

**Objective:** Verify the hard gates and prepare the submission.

Tasks:

1. Run all unit tests.
2. Run API integration tests.
3. Run G1 tests.
4. Run G2 tests.
5. Run G3 tests.
6. Run G4 tests.
7. Run G5 tests.
8. Fix security bugs.
9. Deploy backend.
10. Deploy frontend.
11. Verify production environment.
12. Test using separate accounts.
13. Complete THREATS.md.
14. Complete PROMPTS.md.
15. Complete README.md.
16. Record a project demonstration.
17. Complete the hackathon submission form.

Deliverables:
- Public working application URL.
- Private GitHub repository until the deadline.
- Security test results.
- THREATS.md.
- PROMPTS.md.
- README.md.
- Completed submission form.

**Priority rule:** If time becomes limited, prioritize security correctness, audit integrity and deployment over optional preview enhancements or decorative UI.

---

# 22. THREATS.MD REQUIREMENTS

The repository must contain a THREATS.md file.

Recommended structure:

```markdown
# TrustVault Threat Model

## 1. Security Objectives

## 2. Assets to Protect

## 3. Trust Boundaries

## 4. Potential Attackers

## 5. Threat Scenarios

### IDOR
### Unauthorized API Access
### Permission Escalation
### Revocation Bypass
### Public File Exposure
### Malicious File Upload
### Session Theft
### CSRF
### Audit Manipulation
### Admin Privilege Abuse

## 6. Mitigation Strategies

## 7. Security Test Evidence

## 8. Known Limitations

## 9. Residual Risks
```

Each threat must include:
- Attack scenario.
- Vulnerability.
- Mitigation.
- Relevant code location.
- Test case.
- Test result.

Never claim a threat is prevented unless a corresponding test has been executed successfully.

---

# 23. PROMPTS.MD REQUIREMENTS

PROMPTS.md must be maintained throughout development.

Minimum: five dated entries.

At least two entries must cover:
- Authorization and access control.
- Audit integrity or revocation.

Recommended format:

```markdown
# AI Development Prompt Log

## Entry 1 — [Date]

### Prompt
What was requested from the AI?

### AI Output
What did the AI generate?

### Problem Identified
What was incorrect, incomplete or insecure?

### Correction
What changes were made?

### Verification
Which tests were performed?

### Commit
Git commit link.

---

## Entry 2 — [Date]

...
```

Important:
- Document actual prompts.
- Record actual AI mistakes.
- Record your actual corrections.
- Include real commit links.
- Do not fabricate AI mistakes or test results.

The purpose is to demonstrate that AI-assisted development was reviewed and understood.

---

# 24. ACCEPTANCE CRITERIA

The application must not be considered complete until all critical requirements pass.

## Authentication

- [ ] User registration.
- [ ] Email verification.
- [ ] Secure password hashing.
- [ ] Secure session handling.
- [ ] Logout invalidates session.
- [ ] Disabled account denied.

## Document management

- [ ] Upload supported formats.
- [ ] 10 MB limit.
- [ ] Private storage.
- [ ] Owner document list.
- [ ] Recipient document list.
- [ ] Preview supported files.
- [ ] Secure download.
- [ ] Soft deletion.

## Sharing

- [ ] Search by email.
- [ ] Search by username.
- [ ] Share with view permission.
- [ ] Share with download permission.
- [ ] Change permission.
- [ ] Revoke access.

## Security

- [ ] G1 unauthorized access blocked.
- [ ] G2 immediate revocation verified.
- [ ] G3 permission enforcement verified.
- [ ] G4 owner-only controls verified.
- [ ] Admin exceptions require reasons.
- [ ] No public file URLs.
- [ ] No client-side authorization dependency.

## Audit

- [ ] Upload event.
- [ ] Share event.
- [ ] Revoke event.
- [ ] View event.
- [ ] Download event.
- [ ] Login event.
- [ ] Failed login event.
- [ ] Denied access event.
- [ ] Admin action event.
- [ ] Hash chain verification.
- [ ] External checkpoint verification.
- [ ] No application audit edit/delete endpoint.

## Deployment

- [ ] Public frontend.
- [ ] Working backend.
- [ ] Persistent MongoDB.
- [ ] Private file storage.
- [ ] Environment secrets configured.
- [ ] Production security tests passed.

---

# 25. KNOWN LIMITATIONS AND FUTURE IMPROVEMENTS

## 25.1 Known Limitations

1. Revocation cannot erase files previously downloaded by a recipient.
2. Screenshots and manual copying of visible content cannot be completely prevented.
3. Office file previews require a secure conversion pipeline.
4. Free-tier infrastructure may have cold starts and storage limitations.
5. External checkpoint storage needs independent protection and monitoring.
6. Hash chaining detects unauthorized modification but does not independently prevent privileged infrastructure compromise.
7. A fully compromised application server may expose information while the server is processing an authorized request.
8. Email delivery depends on the selected provider.

## 25.2 Future Enhancements

- Antivirus scanning.
- Advanced PDF watermarking.
- Multi-factor authentication.
- Enterprise organization management.
- Document expiration policies.
- Automated suspicious-access detection.
- External immutable audit retention.
- Hardware-backed signing keys.
- Advanced administrator approval workflows.
- Data-loss prevention controls.

---

# 26. FINAL PROJECT SUCCESS DEFINITION

TrustVault is ready for evaluation only when the deployed application demonstrates the following scenario:

1. Alice registers and verifies her email.
2. Alice uploads a confidential document.
3. Bob cannot access the document before receiving permission.
4. Alice shares the document with Bob using view permission.
5. Bob can preview the document but cannot download the original.
6. Alice upgrades Bob's permission to download.
7. Bob can download the document.
8. Alice revokes Bob's access.
9. Bob can no longer preview or download the document.
10. Charlie, who was never given access, cannot reach it using a guessed ID or direct API call.
11. An administrator can investigate audit records without automatically viewing the document.
12. An exceptional administrative operation requires a reason and is audited.
13. The owner can inspect the document's audit history.
14. The audit verification tool confirms chain integrity.
15. Unauthorized audit modifications are detectable through integrity verification and external checkpoints.

All five security gates must pass independently.

---

# 27. FINAL DEVELOPMENT PRINCIPLES

The following principles govern the entire project:

1. Backend authorization comes before frontend functionality.
2. Private storage is mandatory.
3. Every access request must check current permission.
4. Revocation must invalidate all subsequent access.
5. Document ownership must never come from client input.
6. View permission must never silently become download permission.
7. Admin privileges must follow least privilege.
8. Audit events must be coordinated with security-sensitive operations.
9. Failed security operations must fail safely.
10. All claimed features must have corresponding test evidence.

## FINAL PROJECT STATEMENT

TrustVault is not simply a document-upload application. It is an authorization-focused document-sharing system designed around privacy, permission enforcement, immediate revocation and verifiable security auditing.

The success of the project will be measured by what an unauthorized user cannot access, what a revoked user can no longer reach, and whether the audit history can be independently verified.

**Development target: Four days.**

**Primary success condition: All five security guarantees must pass on the deployed application.**

**END OF PRODUCT REQUIREMENTS DOCUMENT**