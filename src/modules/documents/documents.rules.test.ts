import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestError } from "../../lib/app-error";
import {
  assertFileAllowed,
  buildDownloadFileName,
  buildStorageKey,
  cleanOriginalFileName,
  detectFileKind,
} from "./documents.rules";

const jpegStart = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const pngStart = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const webpStart = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);
const pdfStart = Buffer.from("%PDF-1.7\n");

describe("detectFileKind", () => {
  it("knows JPG, PNG, WebP and PDF by their first bytes", () => {
    assert.equal(detectFileKind(jpegStart), "jpeg");
    assert.equal(detectFileKind(pngStart), "png");
    assert.equal(detectFileKind(webpStart), "webp");
    assert.equal(detectFileKind(pdfStart), "pdf");
  });

  it("does not know other files, like a GIF or a text file", () => {
    assert.equal(detectFileKind(Buffer.from("GIF89a")), null);
    assert.equal(detectFileKind(Buffer.from("hello")), null);
    assert.equal(detectFileKind(Buffer.alloc(0)), null);
  });
});

describe("assertFileAllowed", () => {
  it("allows a photo for every type", () => {
    assert.doesNotThrow(() => assertFileAllowed("NID_FRONT", "jpeg"));
    assert.doesNotThrow(() => assertFileAllowed("PHOTO", "png"));
    assert.doesNotThrow(() => assertFileAllowed("AGREEMENT", "webp"));
  });

  it("allows a PDF only for the agreement", () => {
    assert.doesNotThrow(() => assertFileAllowed("AGREEMENT", "pdf"));
    assert.throws(() => assertFileAllowed("NID_FRONT", "pdf"), BadRequestError);
    assert.throws(() => assertFileAllowed("PHOTO", "pdf"), BadRequestError);
  });

  it("refuses a file it does not know", () => {
    assert.throws(() => assertFileAllowed("AGREEMENT", null), BadRequestError);
  });
});

describe("buildStorageKey", () => {
  it("puts the file in the tenancy's folder with a readable type and a random part", () => {
    assert.equal(buildStorageKey("t1", "NID_FRONT", "jpg", "abc"), "tenancies/t1/nid-front-abc.jpg");
    assert.equal(buildStorageKey("t1", "AGREEMENT", "pdf", "xyz"), "tenancies/t1/agreement-xyz.pdf");
  });
});

describe("buildDownloadFileName", () => {
  it("names the file after the flat, the tenant and the type", () => {
    const name = buildDownloadFileName({
      flatCode: "2A",
      nameEn: "Abdul Karim",
      type: "NID_FRONT",
      storageKey: "tenancies/t1/nid-front-abc.jpg",
    });
    assert.equal(name, "2A-abdul-karim-nid-front.jpg");
  });

  it("keeps the PDF ending for a PDF agreement", () => {
    const name = buildDownloadFileName({
      flatCode: "1B",
      nameEn: "Rina",
      type: "AGREEMENT",
      storageKey: "tenancies/t1/agreement-abc.pdf",
    });
    assert.equal(name, "1B-rina-agreement.pdf");
  });

  it("leaves out characters a phone may not save, like quotes", () => {
    const name = buildDownloadFileName({
      flatCode: "3A",
      nameEn: ' Md. "Rahim" Uddin ',
      type: "PHOTO",
      storageKey: "tenancies/t1/photo-abc.jpg",
    });
    assert.equal(name, "3A-md-rahim-uddin-photo.jpg");
  });
});

describe("cleanOriginalFileName", () => {
  it("trims the name and uses 'file' when it is empty", () => {
    assert.equal(cleanOriginalFileName("  IMG_2041.jpg "), "IMG_2041.jpg");
    assert.equal(cleanOriginalFileName("   "), "file");
  });

  it("cuts a very long name", () => {
    assert.equal(cleanOriginalFileName("a".repeat(500)).length, 200);
  });
});
