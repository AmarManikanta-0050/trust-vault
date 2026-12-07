import crypto from "node:crypto";
import mongoose from "mongoose";
import { AuditEvent } from "../models/AuditEvent.js";
import { AuditHead } from "../models/AuditHead.js";
import { Document } from "../models/Document.js";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  NotFoundError,
} from "../utils/errors.js";
import {
  GENESIS_HASH,
  computeAuditEventHash,
  sanitizeAuditMetadata,
} from "../utils/auditHash.js";

export const AUDIT_HEAD_ID = "main-audit-chain";

// Serializes non-transaction standalone/mocked writes so sequences stay gap-free and strictly ordered.
let nonTxWriteQueue = Promise.resolve();

function enqueueStandaloneWrite(task) {
  const run = nonTxWriteQueue.then(task, task);
  nonTxWriteQueue = run.catch(() => {});
  return run;
}

function isReplicaSetUnsupportedError(err) {
  const message = String(err?.message || "");
  return (
    err?.code === 20 ||
    err?.codeName === "IllegalOperation" ||
    /transaction numbers are only allowed on a replica set/i.test(message) ||
    /transactions are not supported/i.test(message)
  );
}

async function getOrInitHead(session) {
  const query = AuditHead.findById(AUDIT_HEAD_ID);
  let head = session && typeof query?.session === "function"
    ? await query.session(session)
    : await query;

  if (!head) {
    const initial = {
      _id: AUDIT_HEAD_ID,
      latestSequence: 0,
      latestHash: GENESIS_HASH,
      updatedAt: new Date(),
    };
    const created = session
      ? await AuditHead.create([initial], { session })
      : await AuditHead.create(initial);
    head = Array.isArray(created) ? created[0] : created;
  }

  return head;
}

async function writeAuditEventCore(input, session = null) {
  const eventId = input.eventId || input.idempotencyKey || crypto.randomUUID();

  const existingQuery = AuditEvent.findOne({ eventId });
  const existing =
    session && typeof existingQuery?.session === "function"
      ? await existingQuery.session(session)
      : await existingQuery;
  if (existing) {
    return existing;
  }

  const head = await getOrInitHead(session);
  const sequence = head.latestSequence + 1;
  const previousHash = head.latestHash;
  const timestamp = input.timestamp instanceof Date ? input.timestamp : new Date();
  const metadata = sanitizeAuditMetadata(input.metadata || {});

  const draftEvent = {
    eventId,
    sequence,
    actorId: input.actorId || null,
    actorType: input.actorType || "anonymous",
    action: input.action,
    documentId: input.documentId || null,
    targetUserId: input.targetUserId || null,
    outcome: input.outcome,
    reason: input.reason ?? null,
    timestamp,
    previousHash,
    metadata,
  };

  const currentHash = computeAuditEventHash(previousHash, draftEvent);
  const fullEvent = { ...draftEvent, currentHash };

  const created = session
    ? await AuditEvent.create([fullEvent], { session })
    : await AuditEvent.create(fullEvent);
  const savedEvent = Array.isArray(created) ? created[0] : created;

  const updatedHead = await AuditHead.findOneAndUpdate(
    { _id: AUDIT_HEAD_ID, latestSequence: head.latestSequence },
    {
      $set: {
        latestSequence: sequence,
        latestHash: currentHash,
        updatedAt: new Date(),
      },
    },
    {
      new: true,
      ...(session ? { session } : {}),
    }
  );

  if (!updatedHead) {
    throw new InternalServerError(
      "Security operation could not be completed",
      "AUDIT_CONCURRENCY_ERROR"
    );
  }

  return savedEvent;
}

export async function recordAuditEvent(input, options = {}) {
  if (!input?.action || !input?.outcome) {
    throw new InternalServerError(
      "Security operation could not be completed",
      "AUDIT_INVALID_EVENT"
    );
  }

  if (options.session) {
    return writeAuditEventCore(input, options.session);
  }

  if (mongoose.connection.readyState === 1 && typeof mongoose.startSession === "function") {
    const dbSession = await mongoose.startSession();
    try {
      let result;
      await dbSession.withTransaction(async () => {
        result = await writeAuditEventCore(input, dbSession);
      });
      return result;
    } catch (err) {
      if (!isReplicaSetUnsupportedError(err)) {
        throw err;
      }
    } finally {
      await dbSession.endSession();
    }
  }

  return enqueueStandaloneWrite(() => writeAuditEventCore(input, null));
}

export async function runWithAuditTransaction(work) {
  if (mongoose.connection.readyState === 1 && typeof mongoose.startSession === "function") {
    const dbSession = await mongoose.startSession();
    try {
      let result;
      await dbSession.withTransaction(async () => {
        result = await work(dbSession);
      });
      return result;
    } catch (err) {
      if (!isReplicaSetUnsupportedError(err)) {
        throw err;
      }
    } finally {
      await dbSession.endSession();
    }
  }

  return work(null);
}

function parsePagination(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function buildAuditFilter(query = {}, baseFilter = {}) {
  const filter = { ...baseFilter };

  if (typeof query.action === "string" && query.action.trim()) {
    filter.action = query.action.trim();
  }

  if (typeof query.outcome === "string" && query.outcome.trim()) {
    const outcome = query.outcome.trim();
    if (!["success", "failure", "denied"].includes(outcome)) {
      throw new BadRequestError("Invalid audit outcome filter", "VALIDATION_ERROR");
    }
    filter.outcome = outcome;
  }

  if (typeof query.actorId === "string" && query.actorId.trim()) {
    if (!mongoose.Types.ObjectId.isValid(query.actorId.trim())) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    filter.actorId = query.actorId.trim();
  }

  return filter;
}

export async function listOwnerDocumentsAudit({ user, query = {} }) {
  const { page, limit, skip } = parsePagination(query);

  const ownedDocs = await Document.find({ ownerId: user._id }).select("_id");
  const ownedIds = ownedDocs.map((doc) => doc._id.toString());

  if (typeof query.documentId === "string" && query.documentId.trim()) {
    const requestedDocId = query.documentId.trim();
    if (!mongoose.Types.ObjectId.isValid(requestedDocId)) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    if (!ownedIds.includes(requestedDocId)) {
      await recordAuditEvent({
        actorId: user._id,
        actorType: user.accountRole || "user",
        action: "ACCESS_DENIED",
        documentId: requestedDocId,
        outcome: "denied",
        reason: "Only the document owner can view document audit history",
      });
      throw new ForbiddenError(
        "You do not have permission to access this audit trail"
      );
    }
    const filter = buildAuditFilter(query, { documentId: requestedDocId });
    const [events, total] = await Promise.all([
      AuditEvent.find(filter)
        .sort({ sequence: -1, timestamp: -1 })
        .skip(skip)
        .limit(limit),
      AuditEvent.countDocuments(filter),
    ]);
    return {
      events,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  if (ownedIds.length === 0) {
    return {
      events: [],
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const filter = buildAuditFilter(query, { documentId: { $in: ownedIds } });
  const [events, total] = await Promise.all([
    AuditEvent.find(filter)
      .sort({ sequence: -1, timestamp: -1 })
      .skip(skip)
      .limit(limit),
    AuditEvent.countDocuments(filter),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function listDocumentAudit({ user, documentId, query = {} }) {
  if (!documentId || !mongoose.Types.ObjectId.isValid(String(documentId))) {
    throw new BadRequestError("Invalid identifier format", "INVALID_ID");
  }

  const document = await Document.findById(documentId);
  if (!document) {
    throw new NotFoundError("Document is unavailable", "DOCUMENT_UNAVAILABLE");
  }

  if (!document.ownerId.equals(user._id)) {
    await recordAuditEvent({
      actorId: user._id,
      actorType: user.accountRole || "user",
      action: "ACCESS_DENIED",
      documentId: document._id,
      outcome: "denied",
      reason: "Only the document owner can view document audit history",
    });
    throw new ForbiddenError("You do not have permission to access this resource");
  }

  const { page, limit, skip } = parsePagination(query);
  const filter = buildAuditFilter(query, { documentId: document._id });

  const [events, total] = await Promise.all([
    AuditEvent.find(filter)
      .sort({ sequence: -1, timestamp: -1 })
      .skip(skip)
      .limit(limit),
    AuditEvent.countDocuments(filter),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function listGlobalAudit({ query = {} }) {
  const { page, limit, skip } = parsePagination(query);
  const baseFilter = {};

  if (typeof query.documentId === "string" && query.documentId.trim()) {
    if (!mongoose.Types.ObjectId.isValid(query.documentId.trim())) {
      throw new BadRequestError("Invalid identifier format", "INVALID_ID");
    }
    baseFilter.documentId = query.documentId.trim();
  }

  const filter = buildAuditFilter(query, baseFilter);
  const [events, total] = await Promise.all([
    AuditEvent.find(filter)
      .sort({ sequence: -1, timestamp: -1 })
      .skip(skip)
      .limit(limit),
    AuditEvent.countDocuments(filter),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function verifyAuditChain() {
  const head = await AuditHead.findById(AUDIT_HEAD_ID);
  const events = await AuditEvent.find({}).sort({ sequence: 1 });

  if (events.length === 0) {
    if (
      head &&
      (head.latestSequence !== 0 || head.latestHash !== GENESIS_HASH)
    ) {
      return {
        valid: false,
        totalEvents: 0,
        brokenAtSequence: 1,
      };
    }

    return {
      valid: true,
      totalEvents: 0,
      brokenAtSequence: null,
    };
  }

  let expectedSequence = 1;
  let expectedPreviousHash = GENESIS_HASH;

  for (const event of events) {
    if (event.sequence !== expectedSequence) {
      return {
        valid: false,
        totalEvents: events.length,
        brokenAtSequence: expectedSequence,
      };
    }

    if (event.previousHash !== expectedPreviousHash) {
      return {
        valid: false,
        totalEvents: events.length,
        brokenAtSequence: event.sequence,
      };
    }

    const recalculated = computeAuditEventHash(event.previousHash, event);
    if (event.currentHash !== recalculated) {
      return {
        valid: false,
        totalEvents: events.length,
        brokenAtSequence: event.sequence,
      };
    }

    expectedSequence += 1;
    expectedPreviousHash = event.currentHash;
  }

  if (
    !head ||
    head.latestSequence !== events.length ||
    head.latestHash !== expectedPreviousHash
  ) {
    return {
      valid: false,
      totalEvents: events.length,
      brokenAtSequence: events.length,
    };
  }

  return {
    valid: true,
    totalEvents: events.length,
    brokenAtSequence: null,
  };
}
