import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { BadRequestError } from "../../lib/app-error";
import { prepareFile } from "./documents.file";

// Makes a plain grey PNG photo of the given size
function makePng(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 120, g: 120, b: 120 } } })
    .png()
    .toBuffer();
}

describe("prepareFile", () => {
  it("turns an NID photo into a JPG no wider than 2000 pixels", async () => {
    const prepared = await prepareFile("NID_FRONT", await makePng(3000, 1500));
    const info = await sharp(prepared.bytes).metadata();

    assert.equal(prepared.extension, "jpg");
    assert.equal(prepared.contentType, "image/jpeg");
    assert.equal(info.format, "jpeg");
    assert.equal(info.width, 2000);
    assert.equal(info.height, 1000);
  });

  it("makes the tenant photo smaller than an NID photo", async () => {
    const prepared = await prepareFile("PHOTO", await makePng(3000, 3000));
    assert.equal((await sharp(prepared.bytes).metadata()).width, 1200);
  });

  it("does not enlarge a small photo", async () => {
    const prepared = await prepareFile("PHOTO", await makePng(400, 300));
    assert.equal((await sharp(prepared.bytes).metadata()).width, 400);
  });

  it("keeps a PDF agreement exactly as it is", async () => {
    const pdf = Buffer.from("%PDF-1.7\n% a tiny test file\n");
    const prepared = await prepareFile("AGREEMENT", pdf);

    assert.equal(prepared.extension, "pdf");
    assert.equal(prepared.contentType, "application/pdf");
    assert.ok(prepared.bytes.equals(pdf));
  });

  it("refuses a PDF for the NID", async () => {
    await assert.rejects(prepareFile("NID_BACK", Buffer.from("%PDF-1.7\n")), BadRequestError);
  });

  it("refuses a damaged photo with a clear message instead of crashing", async () => {
    const broken = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02, 0x03]);
    await assert.rejects(prepareFile("PHOTO", broken), BadRequestError);
  });
});
