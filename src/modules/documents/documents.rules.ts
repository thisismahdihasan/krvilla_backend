import { BadRequestError } from "../../lib/app-error";
import type { DocumentType } from "../../generated/prisma/enums";
import type { UploadableDocumentType } from "./documents.validation";

// Small rules for tenant documents, kept free of storage and the database so they are easy to test.

export type FileKind = "jpeg" | "png" | "webp" | "pdf";

export type ImageSettings = {
  // The longest side in pixels. Bigger photos are shrunk, smaller ones are left as they are.
  maxSide: number;
  // JPG quality from 1 to 100
  quality: number;
};

// NID photos stay sharp enough for police verification and printing. The tenant photo can be smaller.
const imageSettings: Record<UploadableDocumentType, ImageSettings> = {
  NID_FRONT: { maxSide: 2000, quality: 90 },
  NID_BACK: { maxSide: 2000, quality: 90 },
  PHOTO: { maxSide: 1200, quality: 80 },
  AGREEMENT: { maxSide: 2500, quality: 85 },
};

export function imageSettingsFor(type: UploadableDocumentType): ImageSettings {
  return imageSettings[type];
}

// Looks at the first bytes of the file. The file name and the type the browser sends can lie; these bytes cannot.
export function detectFileKind(bytes: Buffer): FileKind | null {
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (textAt(bytes, 0, 4) === "RIFF" && textAt(bytes, 8, 12) === "WEBP") return "webp";
  if (textAt(bytes, 0, 5) === "%PDF-") return "pdf";
  return null;
}

export function assertFileAllowed(type: UploadableDocumentType, kind: FileKind | null): asserts kind is FileKind {
  if (kind === null) {
    throw new BadRequestError("Only JPG, PNG, WebP or PDF files are allowed");
  }
  if (kind === "pdf" && type !== "AGREEMENT") {
    throw new BadRequestError("A PDF is only allowed for the rental agreement. Upload a photo instead.");
  }
}

// Every tenant file is stored under this folder. The "Reset database" workflow empties it.
export const DOCUMENTS_FOLDER = "tenancies/";

// Example: tenancies/<tenancy id>/nid-front-<random>.jpg
// The random part gives every upload a new key, so an old 5-minute link never shows a new file.
export function buildStorageKey(
  tenancyId: string,
  type: UploadableDocumentType,
  extension: "jpg" | "pdf",
  randomPart: string,
) {
  return `${DOCUMENTS_FOLDER}${tenancyId}/${typeSlug(type)}-${randomPart}.${extension}`;
}

// Example: 2A-abdul-karim-nid-front.jpg. Only plain letters, digits and dashes, so any phone can save it.
// The name is included because a flat can also have a sublet tenant.
export function buildDownloadFileName(input: {
  flatCode: string;
  nameEn: string;
  type: DocumentType;
  storageKey: string;
}) {
  const extension = input.storageKey.endsWith(".pdf") ? "pdf" : "jpg";
  const parts = [toSlug(input.flatCode, false), toSlug(input.nameEn, true), typeSlug(input.type)];
  return `${parts.filter((part) => part.length > 0).join("-")}.${extension}`;
}

// The name of the file the admin chose, kept only to show in the list
export function cleanOriginalFileName(name: string) {
  const trimmed = name.trim().slice(0, 200);
  return trimmed.length > 0 ? trimmed : "file";
}

// NID_FRONT becomes nid-front
function typeSlug(type: DocumentType) {
  return type.toLowerCase().replace(/_/g, "-");
}

function toSlug(text: string, lowercase: boolean) {
  const cased = lowercase ? text.toLowerCase() : text;
  return cased.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function startsWithBytes(bytes: Buffer, expected: number[]) {
  return expected.every((value, index) => bytes[index] === value);
}

function textAt(bytes: Buffer, start: number, end: number) {
  return bytes.subarray(start, end).toString("latin1");
}
