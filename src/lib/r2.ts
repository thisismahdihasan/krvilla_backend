import { env } from "../config/env";
import { createFileStorage, createR2Client } from "./file-storage";

// The app's private file storage. Only services import this.
export const fileStorage = createFileStorage(
  createR2Client({
    endpoint: env.R2_ENDPOINT,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  }),
  env.R2_BUCKET,
);

// A file left behind in storage only wastes a little space, so a failed delete must not fail the request.
// Used after the database rows are gone, so the database never points to a missing file.
export async function deleteFilesQuietly(keys: string[]) {
  for (const key of keys) {
    try {
      await fileStorage.deleteFile(key);
    } catch (error) {
      console.error(`Could not delete ${key} from file storage`, error);
    }
  }
}
