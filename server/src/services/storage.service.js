import {
  DeleteObjectCommand,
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
