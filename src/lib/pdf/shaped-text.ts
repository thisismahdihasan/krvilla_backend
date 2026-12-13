import { readFileSync } from "node:fs";

// Bangla letters change shape and join together (ন + ্ + দ becomes ন্দ, ে moves before the letter).
// pdfkit's own text layout gets some of these wrong, so HarfBuzz (the shaping engine that browsers use)
// picks the right glyphs, and each glyph is drawn into the PDF as a vector shape.
// The result looks sharp at any zoom. The only cost: the text in the PDF cannot be selected or copied.

// harfbuzzjs is an ES module that starts its WebAssembly when it loads, so it can only be loaded with import()
function loadHarfBuzz() {
  return import("harfbuzzjs");
}

type HarfBuzz = Awaited<ReturnType<typeof loadHarfBuzz>>;

export type ShapedFont = {
  hb: HarfBuzz;
  font: InstanceType<HarfBuzz["Font"]>;
  unitsPerEm: number;
  ascender: number;
  descender: number;
  // The outline of each glyph, kept after the first use
  glyphPaths: Map<number, string>;
};

type Glyph = {
  id: number;
  xAdvance: number;
  xOffset: number;
  yOffset: number;
};

export type TextOptions = {
  size: number;
  color: string;
  // Lines the text up inside `width`. Left is the default.
  align?: "left" | "right" | "center";
  width?: number;
  // When true, y is the middle of the line instead of its top
  middle?: boolean;
};

export async function loadShapedFont(filePath: string): Promise<ShapedFont> {
  const hb = await loadHarfBuzz();
  const face = new hb.Face(new hb.Blob(readFileSync(filePath)));
  const font = new hb.Font(face);
  const { ascender, descender } = font.hExtents();
  return { hb, font, unitsPerEm: face.upem, ascender, descender, glyphPaths: new Map() };
}

function shape(font: ShapedFont, text: string): Glyph[] {
  const buffer = new font.hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  font.hb.shape(font.font, buffer);
  return buffer.getGlyphInfosAndPositions().map((glyph) => ({
    id: glyph.codepoint,
    xAdvance: glyph.xAdvance ?? 0,
    xOffset: glyph.xOffset ?? 0,
    yOffset: glyph.yOffset ?? 0,
  }));
}

export function measureText(font: ShapedFont, text: string, size: number): number {
  const totalAdvance = shape(font, text).reduce((sum, glyph) => sum + glyph.xAdvance, 0);
  return (totalAdvance * size) / font.unitsPerEm;
}

export function lineHeight(font: ShapedFont, size: number): number {
  return ((font.ascender - font.descender) * size) / font.unitsPerEm;
}

// True when the font has no glyph for some letter of the text. Used by the tests.
export function hasMissingGlyphs(font: ShapedFont, text: string): boolean {
  return shape(font, text).some((glyph) => glyph.id === 0);
}

// Draws one line of text. x and y are the top left corner of the line (or of `width` when aligned).
export function drawText(doc: PDFKit.PDFDocument, font: ShapedFont, text: string, x: number, y: number, options: TextOptions) {
  const scale = options.size / font.unitsPerEm;
  const freeSpace = (options.width ?? 0) - measureText(font, text, options.size);
  let penX = x;
  if (options.align === "right") penX = x + freeSpace;
  if (options.align === "center") penX = x + freeSpace / 2;

  const top = options.middle ? y - lineHeight(font, options.size) / 2 : y;
  const baseline = top + font.ascender * scale;

  doc.save();
  doc.fillColor(options.color);
  for (const glyph of shape(font, text)) {
    const outline = glyphOutline(font, glyph.id);
    if (outline) {
      doc.save();
      doc.translate(penX + glyph.xOffset * scale, baseline - glyph.yOffset * scale);
      // Font outlines point up, PDF pages are drawn here with y pointing down
      doc.scale(scale, -scale);
      doc.path(outline).fill();
      doc.restore();
    }
    penX += glyph.xAdvance * scale;
  }
  doc.restore();
}

// Splits text into lines that fit `maxWidth`, breaking at spaces. A single word longer than a line stays whole.
export function wrapText(font: ShapedFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measureText(font, candidate, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function glyphOutline(font: ShapedFont, glyphId: number): string {
  let outline = font.glyphPaths.get(glyphId);
  if (outline === undefined) {
    outline = font.font.glyphToPath(glyphId);
    font.glyphPaths.set(glyphId, outline);
  }
  return outline;
}
