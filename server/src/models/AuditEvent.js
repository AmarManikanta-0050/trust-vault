import mongoose from "mongoose";

const auditEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    sequence: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },
    actorType: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      default: null,
      immutable: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },
    outcome: {
      type: String,
      enum: ["success", "failure", "denied"],
      required: true,
      immutable: true,
    },
    reason: {
      type: String,
      default: null,
      trim: true,
      immutable: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    previousHash: {
      type: String,
      required: true,
      immutable: true,
    },
    currentHash: {
      type: String,
      required: true,
      immutable: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

auditEventSchema.index({ eventId: 1 }, { unique: true });
auditEventSchema.index({ sequence: 1 }, { unique: true });
auditEventSchema.index({ documentId: 1, timestamp: -1 });
auditEventSchema.index({ actorId: 1, timestamp: -1 });
auditEventSchema.index({ timestamp: -1 });

const rejectMutation = function () {
  throw new Error("Audit events are append-only and cannot be modified or deleted");
};

auditEventSchema.pre(
  [
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "replaceOne",
    "deleteOne",
    "deleteMany",
    "findOneAndDelete",
    "findOneAndRemove",
  ],
  rejectMutation
);

export const AuditEvent = mongoose.model("AuditEvent", auditEventSchema);
