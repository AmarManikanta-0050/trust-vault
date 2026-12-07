import { User } from "../models/User.js";
import { UnauthorizedError } from "../utils/errors.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function searchVerifiedUsers({ currentUser, query }) {
  if (!currentUser?._id) {
    throw new UnauthorizedError("Authentication required");
  }

  const trimmed = typeof query === "string" ? query.trim() : "";
  if (!trimmed) {
    return [];
  }

  const pattern = new RegExp(escapeRegex(trimmed), "i");

  const matches = await User.find({
    _id: { $ne: currentUser._id },
    accountStatus: "active",
    emailVerified: true,
    $or: [{ email: pattern }, { username: pattern }],
  })
    .select("_id fullName username email")
    .limit(10);

  return matches.map((user) => ({
    _id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
  }));
}
