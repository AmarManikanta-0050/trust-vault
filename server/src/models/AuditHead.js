import mongoose from "mongoose";

const auditHeadSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: "main-audit-chain",
    },
    latestSequence: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    latestHash: {
      type: String,
      required: true,
    },
    updatedAt: {
      type: Date,
      required: true,
      default: Date.now,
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

export const AuditHead = mongoose.model("AuditHead", auditHeadSchema);
