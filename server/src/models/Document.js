import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    extension: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    checksum: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["active", "deleted"],
      default: "active",
      required: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
      required: true,
      immutable: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.storageKey;
        delete ret.__v;
        return ret;
      },
    },
  }
);

documentSchema.index({ ownerId: 1 });
documentSchema.index({ status: 1 });
documentSchema.index({ uploadedAt: -1 });
documentSchema.index({ ownerId: 1, status: 1 });

export const Document = mongoose.model("Document", documentSchema);
