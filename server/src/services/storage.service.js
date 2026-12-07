import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import mongoose from "mongoose";
import {
  DEFAULT_GRIDFS_BUCKET_NAME,
  getStorageConfig,
} from "../config/storage.js";
import { ServiceUnavailableError } from "../utils/errors.js";

export function getGridFsBucket(bucketNameOverride) {
  const db = mongoose.connection?.db;
  if (!db) {
    throw new ServiceUnavailableError("Document service temporarily unavailable");
  }

  const bucketName =
    bucketNameOverride ||
    getStorageConfig().bucketName ||
    DEFAULT_GRIDFS_BUCKET_NAME;

  return new mongoose.mongo.GridFSBucket(db, { bucketName });
}

function toReadableStream(body) {
  if (!body) {
    throw new ServiceUnavailableError("Document service temporarily unavailable");
  }

  if (typeof body.pipe === "function") {
    return body;
  }

  if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
    return Readable.from(Buffer.from(body));
  }

  if (typeof body.getReader === "function") {
    return Readable.fromWeb(body);
  }

  throw new ServiceUnavailableError("Document service temporarily unavailable");
}

export function createStorageService(options = {}) {
  const resolveBucket = () => {
    if (options.gridFsBucket) {
      return options.gridFsBucket;
    }
    return getGridFsBucket(options.bucketName);
  };

  return {
    async uploadPrivateObject({ key, body, contentType }) {
      if (!key || typeof key !== "string") {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }

      try {
        const bucket = resolveBucket();
        const sourceStream = toReadableStream(body);
        const uploadStream = bucket.openUploadStream(key, {
          metadata: {
            contentType: contentType || "application/octet-stream",
            storageKey: key,
          },
        });

        await pipeline(sourceStream, uploadStream);
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }
    },

    async getPrivateObjectStream({ key }) {
      if (!key || typeof key !== "string") {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }

      let fileDoc;
      let stream;

      try {
        const bucket = resolveBucket();
        const files = await bucket.find({ filename: key }).limit(1).toArray();
        if (!files || files.length === 0) {
          throw new Error("GridFS file missing");
        }
        fileDoc = files[0];
        stream = bucket.openDownloadStream(fileDoc._id);
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }

      return {
        stream,
        contentLength: fileDoc.length,
        contentType: fileDoc.metadata?.contentType,
      };
    },

    async deletePrivateObject({ key }) {
      if (!key || typeof key !== "string") {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }

      try {
        const bucket = resolveBucket();
        const files = await bucket.find({ filename: key }).toArray();
        for (const fileDoc of files) {
          await bucket.delete(fileDoc._id);
        }
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }
    },
  };
}

export async function uploadPrivateObject(params) {
  return createStorageService().uploadPrivateObject(params);
}

export async function getPrivateObjectStream(params) {
  return createStorageService().getPrivateObjectStream(params);
}

export async function deletePrivateObject(params) {
  return createStorageService().deletePrivateObject(params);
}
