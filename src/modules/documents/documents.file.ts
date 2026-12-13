import sharp from "sharp";
import { BadRequestError } from "../../lib/app-error";
import { assertFileAllowed, detectFileKind, imageSettingsFor, type ImageSettings } from "./documents.rules";
import type { UploadableDocumentType } from "./documents.validation";

export type PreparedFile = {
  bytes: Buffer;
  extension: "jpg" | "pdf";
  contentType: "image/jpeg" | "application/pdf";
};

// Checks what the file really is, then gets it ready for storage.
// Photos become JPG (it opens everywhere, police portals and print shops included). PDFs are kept as they are.
export async function prepareFile(type: UploadableDocumentType, bytes: Buffer): Promise<PreparedFile> {
  const kind = detectFileKind(bytes);
  assertFileAllowed(type, kind);

  if (kind === "pdf") {
    return { bytes, extension: "pdf", contentType: "application/pdf" };
  }
  return { bytes: await compressPhoto(bytes, imageSettingsFor(type)), extension: "jpg", contentType: "image/jpeg" };
}

// Turns the photo the right way up, shrinks it if it is too big and saves it as JPG.
// The camera details and location stored inside phone photos are removed.
async function compressPhoto(bytes: Buffer, settings: ImageSettings) {
  try {
    return await sharp(bytes)
      .rotate()
      .resize({ width: settings.maxSide, height: settings.maxSide, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: settings.quality, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new BadRequestError("This photo could not be read. It may be damaged; try another file.");
  }
}
