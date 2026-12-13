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
