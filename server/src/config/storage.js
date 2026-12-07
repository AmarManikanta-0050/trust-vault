import { getConfig } from "./environment.js";

export const DEFAULT_GRIDFS_BUCKET_NAME = "trustvault_files";

export function getStorageConfig() {
  const config = getConfig();
  return {
    provider: "mongodb-gridfs",
    bucketName: config.gridFsBucketName || DEFAULT_GRIDFS_BUCKET_NAME,
  };
}

export function validateStorageConfig() {
  const config = getConfig();
  if (!config.mongoUri) {
    throw new Error("MONGODB_URI is required for MongoDB GridFS document storage");
  }

  return getStorageConfig();
}
