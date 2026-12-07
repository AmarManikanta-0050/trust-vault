import { getConfig } from "./environment.js";

const REQUIRED_R2_FIELDS = [
  ["accountId", "R2_ACCOUNT_ID"],
  ["accessKeyId", "R2_ACCESS_KEY_ID"],
  ["secretAccessKey", "R2_SECRET_ACCESS_KEY"],
  ["bucketName", "R2_BUCKET_NAME"],
  ["endpoint", "R2_ENDPOINT"],
];

export function getStorageConfig() {
  return getConfig().r2;
}

export function validateStorageConfig() {
  const r2 = getStorageConfig();
  const missing = REQUIRED_R2_FIELDS.filter(([key]) => !r2[key]).map(
    ([, envName]) => envName
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required Cloudflare R2 variable(s): ${missing.join(", ")}`
    );
  }

  return r2;
}
