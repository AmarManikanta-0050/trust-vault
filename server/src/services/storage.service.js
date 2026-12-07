import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getStorageConfig, validateStorageConfig } from "../config/storage.js";
import { ServiceUnavailableError } from "../utils/errors.js";

export function createR2Client() {
  const r2 = validateStorageConfig();

  return new S3Client({
    region: "auto",
    endpoint: r2.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
  });
}

function normalizeBodyToStream(body) {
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
  let client = options.s3Client || null;

  const getClient = () => {
    if (!client) {
      client = createR2Client();
    }
    return client;
  };

  const getBucketName = () => {
    if (options.bucketName) {
      return options.bucketName;
    }

    if (options.s3Client) {
      const cfg = getStorageConfig();
      if (cfg.bucketName) {
        return cfg.bucketName;
      }
    }

    return validateStorageConfig().bucketName;
  };

  return {
    async uploadPrivateObject({ key, body, contentType }) {
      const bucket = getBucketName();
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      });

      try {
        await getClient().send(command);
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }
    },

    async getObjectStream({ key }) {
      const bucket = getBucketName();
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      });

      let response;
      try {
        response = await getClient().send(command);
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }

      return {
        stream: normalizeBodyToStream(response?.Body),
        contentLength: response?.ContentLength,
        contentType: response?.ContentType,
      };
    },

    async deleteObject({ key }) {
      const bucket = getBucketName();
      const command = new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      });

      try {
        await getClient().send(command);
      } catch {
        throw new ServiceUnavailableError(
          "Document service temporarily unavailable"
        );
      }
    },
  };
}
