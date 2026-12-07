import mongoose from "mongoose";

const shareSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    permission: {
      type: String,
      enum: ["view", "download"],
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "revoked"],
      default: "active",
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

shareSchema.index({ recipientId: 1, status: 1 });
shareSchema.index({ ownerId: 1, documentId: 1 });
shareSchema.index(
  { documentId: 1, recipientId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" },
  }
);

export const Share = mongoose.model("Share", shareSchema);
