import type { ReceiptLanguage } from "../../generated/prisma/enums";
import { drawText, measureText } from "../../lib/pdf/shaped-text";
import { COLORS, PAGE, type ReceiptFonts } from "./receipt-style";
import { RECEIPT_WORDS } from "./receipt-text";

// The two kinds of stamp on a receipt.
// A cancelled receipt gets a big see-through word across the middle of the page, so nobody can miss it.
// Every other receipt gets a small rubber-stamp box next to the payment method: green "paid" or red "partial".

// A big see-through "বাতিল" / "CANCELLED" across the middle of the page
export function drawCancelledStamp(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, language: ReceiptLanguage) {
  const word = RECEIPT_WORDS[language].stamps.CANCELLED;
  const size = language === "BN" ? 64 : 50;
  const centerY = 372;
  const stampWidth = measureText(fonts.bold, word, size);
  doc.save();
  doc.opacity(0.22);
  doc.rotate(-24, { origin: [PAGE.width / 2, centerY] });
  drawText(doc, fonts.bold, word, (PAGE.width - stampWidth) / 2, centerY, { size, color: COLORS.danger, middle: true });
  doc.restore();
}

// A tilted box with a double border, like a rubber stamp, at the right side of the payment method rows.
// "পরিশোধিত" / "PAID" in green when the month is fully paid, "আংশিক" / "PARTIAL" in red when money is still due
// (red is the brand color for money still due).
export function drawStatusStamp(
  doc: PDFKit.PDFDocument,
  fonts: ReceiptFonts,
  language: ReceiptLanguage,
  status: "PAID" | "PARTIAL",
  paymentMethodTop: number,
) {
  const word = RECEIPT_WORDS[language].stamps[status];
  const color = status === "PAID" ? COLORS.success : COLORS.danger;
  const size = language === "BN" ? 17 : 15;
  const width = measureText(fonts.bold, word, size) + 30;
  const height = 34;
  const left = PAGE.width - PAGE.margin - 8 - width;
  // The payment method takes up to two rows of 24 points; the stamp sits level with their middle
  const top = paymentMethodTop + 4;

  doc.save();
  doc.opacity(0.9);
  doc.rotate(-10, { origin: [left + width / 2, top + height / 2] });
  doc.roundedRect(left, top, width, height, 6).lineWidth(1.8).strokeColor(color).stroke();
  doc.roundedRect(left + 3, top + 3, width - 6, height - 6, 4).lineWidth(0.7).strokeColor(color).stroke();
  // Bangla letters hang from a line at the top, so they look centered when moved down a little
  const textMiddle = top + height / 2 + (language === "BN" ? 1.5 : 0);
  drawText(doc, fonts.bold, word, left, textMiddle, { size, color, align: "center", width, middle: true });
  doc.restore();
}
