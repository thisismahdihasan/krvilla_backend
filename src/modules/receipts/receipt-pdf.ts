import PDFDocument from "pdfkit";
import type { PaymentSource, ReceiptLanguage } from "../../generated/prisma/enums";
import { drawText, lineHeight, measureText, wrapText } from "../../lib/pdf/shaped-text";
import { AMOUNT_ROW_HEIGHT, COLORS, INNER_WIDTH, loadReceiptFonts, PAGE, type ReceiptFonts, VALUE_X } from "./receipt-style";
import { formatDay, formatMomentDay, formatMonth, formatTaka, RECEIPT_WORDS } from "./receipt-text";
import type { ReceiptAmounts } from "./receipts.rules";

// Draws the receipt PDF. The layout is the sample Mahdi approved (A5, Hind Siliguri, green brand colors).

export type ReceiptData = {
  language: ReceiptLanguage;
  number: string;
  paidOn: string;
  month: string;
  tenantName: string;
  flatCode: string;
  amountDue: number;
  amounts: ReceiptAmounts;
  source: PaymentSource;
  transactionRef: string | null;
  voided: { at: Date; reason: string } | null;
};

export async function buildReceiptPdf(receipt: ReceiptData): Promise<Buffer> {
  const fonts = await loadReceiptFonts();
  const words = RECEIPT_WORDS[receipt.language];
  const doc = new PDFDocument({ size: "A5", margin: 0, info: { Title: `${words.title} ${receipt.number}` } });
  const finished = collectPdf(doc);

  drawHeader(doc, fonts, receipt);
  let y = drawTitle(doc, fonts, receipt);
  if (receipt.voided) y = drawCancelledNotice(doc, fonts, receipt.language, receipt.voided, y);
  y = drawTenantInfo(doc, fonts, receipt, y);
  y = drawAmounts(doc, fonts, receipt, y);
  drawPaymentMethod(doc, fonts, receipt, y);
  if (receipt.voided) drawCancelledStamp(doc, fonts, receipt);
  drawFooter(doc, fonts, receipt);

  doc.end();
  return finished;
}

function collectPdf(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

function drawHeader(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData) {
  const words = RECEIPT_WORDS[receipt.language];
  const centered = { align: "center", width: INNER_WIDTH } as const;
  doc.rect(0, 0, PAGE.width, 112).fill(COLORS.tint);
  doc.rect(0, 0, PAGE.width, 5).fill(COLORS.primary);
  drawText(doc, fonts.bold, words.house, PAGE.margin, 22, { ...centered, size: 24, color: COLORS.primary });
  drawText(doc, fonts.regular, words.address, PAGE.margin, 60, { ...centered, size: 10, color: COLORS.mutedText });
  drawText(doc, fonts.regular, words.mobile, PAGE.margin, 78, { ...centered, size: 10, color: COLORS.mutedText });
}

// The green title pill, then the receipt number and date. Returns where the next part starts.
function drawTitle(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData): number {
  const words = RECEIPT_WORDS[receipt.language];
  const pillWidth = measureText(fonts.semibold, words.title, 13) + 28;
  doc.roundedRect((PAGE.width - pillWidth) / 2, 128, pillWidth, 26, 13).fill(COLORS.primary);
  drawText(doc, fonts.semibold, words.title, PAGE.margin, 141, {
    size: 13,
    color: COLORS.white,
    align: "center",
    width: INNER_WIDTH,
    middle: true,
  });

  const small = { size: 10, color: COLORS.mutedText };
  const date = formatDay(receipt.language, receipt.paidOn);
  drawText(doc, fonts.regular, `${words.receiptNumber}: ${receipt.number}`, PAGE.margin, 168, small);
  drawText(doc, fonts.regular, `${words.date}: ${date}`, PAGE.margin, 168, { ...small, align: "right", width: INNER_WIDTH });
  return 190;
}

// The red box that says when and why the payment was voided. A long reason is cut to 2 lines.
function drawCancelledNotice(
  doc: PDFKit.PDFDocument,
  fonts: ReceiptFonts,
  language: ReceiptLanguage,
  voided: { at: Date; reason: string },
  y: number,
): number {
  const text = RECEIPT_WORDS[language].cancelledLine(formatMomentDay(language, voided.at), voided.reason);
  const size = 9.5;
  const lines = firstLines(wrapText(fonts.semibold, text, size, INNER_WIDTH - 20), 2);
  const step = lineHeight(fonts.semibold, size);
  const boxHeight = lines.length * step + 12;

  doc.roundedRect(PAGE.margin, y, INNER_WIDTH, boxHeight, 6).fill(COLORS.dangerTint);
  lines.forEach((line, index) => {
    drawText(doc, fonts.semibold, line, PAGE.margin + 10, y + 6 + index * step, { size, color: COLORS.danger });
  });
  return y + boxHeight + 6;
}

// Tenant name, flat and month. A long name wraps onto a second line.
function drawTenantInfo(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData, y: number): number {
  const words = RECEIPT_WORDS[receipt.language];
  doc.moveTo(PAGE.margin, y).lineTo(PAGE.width - PAGE.margin, y).lineWidth(0.7).strokeColor(COLORS.border).stroke();
  let rowY = y + 10;
  const rows: [string, string][] = [
    [words.tenant, receipt.tenantName],
    [words.flat, receipt.flatCode],
    [words.month, formatMonth(receipt.language, receipt.month)],
  ];
  for (const [label, value] of rows) {
    drawText(doc, fonts.regular, label, PAGE.margin, rowY, { size: 11, color: COLORS.mutedText });
    const lines = firstLines(wrapText(fonts.semibold, value, 11.5, PAGE.width - PAGE.margin - VALUE_X), 2);
    lines.forEach((line, index) => {
      drawText(doc, fonts.semibold, line, VALUE_X, rowY + index * 18, { size: 11.5, color: COLORS.text });
    });
    rowY += 23 + (lines.length - 1) * 18;
  }
  return rowY + 6;
}

// The box with the money: monthly rent, paid before, paid now (highlighted), total paid and remaining
function drawAmounts(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData, y: number): number {
  const words = RECEIPT_WORDS[receipt.language];
  const { amounts, language } = receipt;
  const rows = [
    { label: words.monthlyRent, value: formatTaka(language, receipt.amountDue), kind: "plain" },
    { label: words.paidBefore, value: formatTaka(language, amounts.paidBefore), kind: "plain" },
    { label: words.paidNow, value: formatTaka(language, amounts.paidNow), kind: "highlight" },
    { label: words.totalPaid, value: formatTaka(language, amounts.totalPaid), kind: "plain" },
    {
      label: words.remaining,
      value: amounts.remaining > 0 ? formatTaka(language, amounts.remaining) : words.fullyPaid,
      kind: amounts.remaining > 0 ? "due" : "paid",
    },
  ] as const;

  const boxHeight = AMOUNT_ROW_HEIGHT * rows.length + 4;
  doc.roundedRect(PAGE.margin, y, INNER_WIDTH, boxHeight, 8).lineWidth(0.8).strokeColor(COLORS.border).stroke();

  let rowTop = y + 2;
  rows.forEach((row, index) => {
    const middle = rowTop + AMOUNT_ROW_HEIGHT / 2;
    const isHighlight = row.kind === "highlight";
    const previousIsHighlight = rows[index - 1]?.kind === "highlight";
    if (isHighlight) {
      doc.rect(PAGE.margin + 1, rowTop, INNER_WIDTH - 2, AMOUNT_ROW_HEIGHT).fill(COLORS.tint);
    } else if (index > 0 && !previousIsHighlight) {
      drawDashedLine(doc, PAGE.margin + 12, PAGE.width - PAGE.margin - 12, rowTop, 2);
    }

    const labelStyle = isHighlight ? { size: 12.5, color: COLORS.primary } : { size: 11, color: COLORS.mutedText };
    const labelFont = isHighlight ? fonts.semibold : fonts.regular;
    drawText(doc, labelFont, row.label, PAGE.margin + 14, middle, { ...labelStyle, middle: true });

    const valueColor = { plain: COLORS.text, highlight: COLORS.primary, due: COLORS.danger, paid: COLORS.success }[row.kind];
    const valueFont = isHighlight ? fonts.bold : row.kind === "plain" ? fonts.regular : fonts.semibold;
    drawText(doc, valueFont, row.value, PAGE.margin, middle, {
      size: isHighlight ? 14 : 11.5,
      color: valueColor,
      align: "right",
      width: INNER_WIDTH - 14,
      middle: true,
    });
    rowTop += AMOUNT_ROW_HEIGHT;
  });
  return y + boxHeight + 14;
}

function drawPaymentMethod(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData, y: number) {
  const words = RECEIPT_WORDS[receipt.language];
  const rows: [string, string][] = [[words.paidBy, words.sources[receipt.source]]];
  if (receipt.transactionRef) rows.push([words.trxId, receipt.transactionRef]);
  rows.forEach(([label, value], index) => {
    drawText(doc, fonts.regular, label, PAGE.margin, y + index * 24, { size: 11, color: COLORS.mutedText });
    drawText(doc, fonts.semibold, value, VALUE_X, y + index * 24, { size: 11.5, color: COLORS.text });
  });
}

// A big see-through "বাতিল" / "CANCELLED" across the middle of the page
function drawCancelledStamp(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData) {
  const words = RECEIPT_WORDS[receipt.language];
  const size = receipt.language === "BN" ? 64 : 50;
  const centerY = 372;
  const stampWidth = measureText(fonts.bold, words.cancelledStamp, size);
  doc.save();
  doc.opacity(0.22);
  doc.rotate(-24, { origin: [PAGE.width / 2, centerY] });
  drawText(doc, fonts.bold, words.cancelledStamp, (PAGE.width - stampWidth) / 2, centerY, {
    size,
    color: COLORS.danger,
    middle: true,
  });
  doc.restore();
}

function drawFooter(doc: PDFKit.PDFDocument, fonts: ReceiptFonts, receipt: ReceiptData) {
  const words = RECEIPT_WORDS[receipt.language];
  const lineY = PAGE.height - 40;
  drawDashedLine(doc, PAGE.margin, PAGE.width - PAGE.margin, lineY, 3);
  drawText(doc, fonts.regular, words.footer, PAGE.margin, lineY + 9, {
    size: 9.5,
    color: COLORS.mutedText,
    align: "center",
    width: INNER_WIDTH,
  });
  doc.rect(0, PAGE.height - 5, PAGE.width, 5).fill(COLORS.primary);
}

function drawDashedLine(doc: PDFKit.PDFDocument, fromX: number, toX: number, y: number, dashLength: number) {
  doc.moveTo(fromX, y).lineTo(toX, y).lineWidth(0.5).dash(dashLength, { space: dashLength }).strokeColor(COLORS.border).stroke();
  doc.undash();
}

// Keeps the first `max` lines. When text was cut, the last kept line ends with "…".
function firstLines(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  kept[max - 1] = `${kept[max - 1]} …`;
  return kept;
}
