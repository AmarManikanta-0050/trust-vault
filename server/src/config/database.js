import mongoose from "mongoose";
import { getConfig } from "./environment.js";

export async function connectDatabase(uriOverride) {
  const mongoUri = uriOverride || getConfig().mongoUri;

  if (!mongoUri) {
    throw new Error("MONGODB_URI is required to connect to MongoDB");
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(mongoUri);
  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
