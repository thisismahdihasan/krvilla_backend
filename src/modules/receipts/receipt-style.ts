import path from "node:path";
import { loadShapedFont, type ShapedFont } from "../../lib/pdf/shaped-text";

// Colors, sizes and fonts of the receipt PDF.

// The brand colors, written down in plan.md ("Brand colors"). The website uses the same ones.
export const COLORS = {
  primary: "#1E5B4B",
  tint: "#EEF5F2",
  text: "#1F2328",
  mutedText: "#5F6670",
  border: "#D5DBD8",
  danger: "#B3261E",
  success: "#1E7A46",
  white: "#FFFFFF",
  dangerTint: "#FDECEA",
};

// A5 in points (1 point = 1/72 inch)
export const PAGE = { width: 420, height: 595, margin: 28 };
export const INNER_WIDTH = PAGE.width - 2 * PAGE.margin;
export const VALUE_X = PAGE.margin + 110;
export const AMOUNT_ROW_HEIGHT = 28;

// Works from src (while developing) and from dist (after the build): both are 3 folders below the project
const FONT_FOLDER = path.resolve(__dirname, "../../../assets/fonts");

export type ReceiptFonts = { regular: ShapedFont; semibold: ShapedFont; bold: ShapedFont };

let fontsLoading: Promise<ReceiptFonts> | undefined;

// The fonts are read from disk once and then reused for every receipt
export function loadReceiptFonts(): Promise<ReceiptFonts> {
  fontsLoading ??= Promise.all([
    loadShapedFont(path.join(FONT_FOLDER, "HindSiliguri-Regular.ttf")),
    loadShapedFont(path.join(FONT_FOLDER, "HindSiliguri-SemiBold.ttf")),
    loadShapedFont(path.join(FONT_FOLDER, "HindSiliguri-Bold.ttf")),
  ]).then(([regular, semibold, bold]) => ({ regular, semibold, bold }));
  return fontsLoading;
}
