import crypto from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|authorization|jwt|privatekey|refresh/i;

function isObjectIdLike(value) {
  return (
    value &&
    typeof value === "object" &&
    (value._bsontype === "ObjectId" || typeof value.toHexString === "function")
  );
}

export function sanitizeAuditMetadata(value, depth = 0) {
  if (depth > 6 || value === undefined || value === null) {
    return value ?? null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (isObjectIdLike(value)) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditMetadata(item, depth + 1));
  }

  if (typeof value === "object") {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (val === undefined) {
        continue;
      }
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        cleaned[key] = "[REDACTED]";
      } else {
        cleaned[key] = sanitizeAuditMetadata(val, depth + 1);
      }
    }
    return cleaned;
  }

  return value;
}

export function canonicalizeValue(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (isObjectIdLike(value)) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }

  if (typeof value === "object") {
    const sortedKeys = Object.keys(value).sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0
    );
    const out = {};
    for (const key of sortedKeys) {
      if (value[key] === undefined) {
        continue;
      }
      out[key] = canonicalizeValue(value[key]);
    }
    return out;
  }

  return value;
}

export function canonicalSerialize(value) {
  return JSON.stringify(canonicalizeValue(value));
}

export function buildCanonicalAuditPayload(event, previousHashOverride) {
  const source =
    event && typeof event.toObject === "function" ? event.toObject() : event;

  const timestamp =
    source.timestamp instanceof Date
      ? source.timestamp.toISOString()
      : new Date(source.timestamp).toISOString();

  return {
    sequence: Number(source.sequence),
    eventId: String(source.eventId),
    actorId: source.actorId ? String(source.actorId) : null,
    actorType: String(source.actorType),
    action: String(source.action),
    documentId: source.documentId ? String(source.documentId) : null,
    targetUserId: source.targetUserId ? String(source.targetUserId) : null,
    outcome: String(source.outcome),
    reason:
      source.reason !== undefined && source.reason !== null
        ? String(source.reason)
        : null,
    timestamp,
    previousHash: String(previousHashOverride ?? source.previousHash),
    metadata: sanitizeAuditMetadata(source.metadata || {}),
  };
}

export function computeAuditEventHash(previousHash, event) {
  const canonicalEvent = canonicalSerialize(
    buildCanonicalAuditPayload(event, previousHash)
  );

  return crypto
    .createHash("sha256")
    .update(`${previousHash}${canonicalEvent}`, "utf8")
    .digest("hex");
}
