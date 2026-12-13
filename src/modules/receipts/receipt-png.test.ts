import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildReceiptPdf, type ReceiptData } from "./receipt-pdf";
import { pdfFirstPageToPng } from "../../lib/pdf/pdf-to-png";

const receipt: ReceiptData = {
  language: "BN",
  number: "KRV-4F7Q2K9X",
  paidOn: "2026-12-13",
  month: "2026-12",
  tenantName: "মোঃ আব্দুল করিম",
  flatCode: "2A",
  amountDue: 8500,
  amounts: { paidBefore: 3000, paidNow: 5000, totalPaid: 8000, remaining: 500 },
  source: "BKASH",
  transactionRef: "CLK7X9Q2M1",
  voided: { at: new Date("2026-12-14T05:00:00Z"), reason: "ভুল পরিমাণ" },
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// A PNG file stores its width and height right after the signature, in the "IHDR" block
function pngSize(png: Buffer) {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe("pdfFirstPageToPng", () => {
  it("turns a receipt PDF into a PNG at 2.5 pixels per point", async () => {
    const png = await pdfFirstPageToPng(await buildReceiptPdf(receipt));
    assert.deepEqual(png.subarray(0, 8), PNG_SIGNATURE);
    // A5 is 419.5 × 595.3 points, rounded up to whole pixels
    assert.deepEqual(pngSize(png), { width: 1049, height: 1489 });
  });

  it("draws the page instead of leaving it blank", async () => {
    const empty = await pdfFirstPageToPng(await buildReceiptPdf({ ...receipt, voided: null }));
    const cancelled = await pdfFirstPageToPng(await buildReceiptPdf(receipt));
    // A blank page would compress to a few hundred bytes, and the stamp changes the picture
    assert.ok(empty.length > 50_000, `picture is only ${empty.length} bytes`);
    assert.notDeepEqual(empty, cancelled);
  });

  it("makes pictures one after another, and one bad PDF does not stop the next", async () => {
    const pdf = await buildReceiptPdf({ ...receipt, language: "EN", tenantName: "Md. Abdul Karim" });
    const results = await Promise.allSettled([
      pdfFirstPageToPng(pdf),
      pdfFirstPageToPng(Buffer.from("not a pdf")),
      pdfFirstPageToPng(pdf),
    ]);
    assert.deepEqual(
      results.map((result) => result.status),
      ["fulfilled", "rejected", "fulfilled"],
    );
  });
});
