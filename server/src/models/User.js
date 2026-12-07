import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_.-]+$/,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    accountRole: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      required: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
      required: true,
    },
    verificationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    verificationExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    accountStatus: {
      type: String,
      enum: ["active", "disabled"],
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.verificationTokenHash;
        delete ret.verificationExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true });

export const User = mongoose.model("User", userSchema);
