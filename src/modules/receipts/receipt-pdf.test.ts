import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasMissingGlyphs } from "../../lib/pdf/shaped-text";
import { buildReceiptPdf, type ReceiptData } from "./receipt-pdf";
import { loadReceiptFonts } from "./receipt-style";
import { RECEIPT_WORDS } from "./receipt-text";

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
  voided: null,
};

describe("receipt PDF", () => {
  it("has every letter of the receipt's fixed words in the font", async () => {
    const { regular, semibold, bold } = await loadReceiptFonts();
    for (const words of Object.values(RECEIPT_WORDS)) {
      const texts = Object.values(words).flatMap((value: unknown) => {
        if (typeof value === "string") return [value];
        if (typeof value === "function") return [value("১৩ ডিসেম্বর, ২০২৬", "13 December 2026")];
        return Object.values(value as Record<string, string>);
      });
      for (const text of texts) {
        for (const font of [regular, semibold, bold]) {
          assert.equal(hasMissingGlyphs(font, text), false, `missing letters in "${text}"`);
        }
      }
    }
  });

  it("builds a Bangla, an English, a fully paid and a cancelled receipt", async () => {
    const fullyPaid = { paidBefore: 3500, paidNow: 5000, totalPaid: 8500, remaining: 0 };
    const files = [
      await buildReceiptPdf(receipt),
      await buildReceiptPdf({ ...receipt, amounts: fullyPaid }),
      await buildReceiptPdf({ ...receipt, language: "EN", tenantName: "Md. Abdul Karim", amounts: fullyPaid }),
      await buildReceiptPdf({ ...receipt, language: "EN", tenantName: "Md. Abdul Karim" }),
      await buildReceiptPdf({ ...receipt, voided: { at: new Date("2026-12-14T05:00:00Z"), reason: "ভুল পরিমাণ" } }),
    ];
    for (const file of files) {
      assert.equal(file.subarray(0, 5).toString(), "%PDF-");
    }
  });
});
