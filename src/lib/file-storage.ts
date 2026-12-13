import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// A link to a private file works for 5 minutes, then it stops opening
export const LINK_LIFETIME_SECONDS = 5 * 60;

type R2Settings = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
};

// Cloudflare R2 speaks the same language as Amazon S3, so the official S3 client works with it
export function createR2Client(settings: R2Settings) {
  return new S3Client({
    region: "auto",
    endpoint: settings.endpoint,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
    // Without these, newer clients add checksum checks that R2 links opened in a browser cannot pass
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

export type FileStorage = ReturnType<typeof createFileStorage>;

// Saves, removes and links to files in one private bucket.
// The client is passed in, so tests can use a fake one and never touch the real bucket.
export function createFileStorage(client: S3Client, bucket: string) {
  return {
    async saveFile(key: string, body: Buffer, contentType: string) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
    },

    async deleteFile(key: string) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },

    // The keys of every file whose key starts with the folder, like "tenancies/".
    // Storage sends at most 1000 keys at a time, so this asks page by page until there are no more.
    async listFileKeys(folder: string) {
      const keys: string[] = [];
      let nextPage: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({ Bucket: bucket, Prefix: folder, ContinuationToken: nextPage }),
        );
        for (const file of page.Contents ?? []) {
          if (file.Key) {
            keys.push(file.Key);
          }
        }
        nextPage = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (nextPage);
      return keys;
    },

    // Opens the file in the browser
    createViewLink(key: string) {
      const command = new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: "inline" });
      return getSignedUrl(client, command, { expiresIn: LINK_LIFETIME_SECONDS });
    },

    // Saves the file on the phone or computer under a clear name, like 2A-abdul-karim-nid-front.jpg
    createDownloadLink(key: string, fileName: string) {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${fileName}"`,
      });
      return getSignedUrl(client, command, { expiresIn: LINK_LIFETIME_SECONDS });
    },
  };
}
