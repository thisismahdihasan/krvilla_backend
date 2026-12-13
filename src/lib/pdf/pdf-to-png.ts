import { createCanvas } from "@napi-rs/canvas";

// Turns the first page of a PDF into a PNG picture.
// The receipt page on the website shows the receipt as a picture, because Android phones cannot show a PDF inside a page.
// The picture is made from the very same PDF, so both always look the same.
// pdf.js (the PDF viewer inside Firefox) draws the page; @napi-rs/canvas is the canvas it draws on.

// How many pixels per PDF point. An A5 page (420 points wide) becomes about 1050 pixels wide: sharp on a phone screen.
const PIXELS_PER_POINT = 2.5;

// pdf.js is an ES module, so it can only be loaded with import(). It is loaded on the first picture, not at startup,
// so the server only spends its memory once someone opens a picture.
function loadPdfJs() {
  return import("pdfjs-dist/legacy/build/pdf.mjs");
}

let pdfJsLoading: ReturnType<typeof loadPdfJs> | undefined;

// Pictures are made one at a time. Two at once would need twice the memory, and the free server has little.
let previousJob: Promise<unknown> = Promise.resolve();

export function pdfFirstPageToPng(pdf: Buffer): Promise<Buffer> {
  const job = previousJob.then(() => renderFirstPage(pdf));
  // The next picture waits for this one, whether this one worked or failed
  previousJob = job.catch(() => undefined);
  return job;
}

async function renderFirstPage(pdf: Buffer): Promise<Buffer> {
  pdfJsLoading ??= loadPdfJs();
  const pdfJs = await pdfJsLoading;

  // pdf.js takes over the bytes it is given, so it gets a copy. It only logs real errors, not hints.
  const loadingTask = pdfJs.getDocument({ data: new Uint8Array(pdf), verbosity: pdfJs.VerbosityLevel.ERRORS });
  try {
    const document = await loadingTask.promise;
    const page = await document.getPage(1);
    const viewport = page.getViewport({ scale: PIXELS_PER_POINT });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    // @napi-rs/canvas draws like a browser canvas, but its TypeScript type has another name, so it is cast
    const context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
    await page.render({ canvas: null, canvasContext: context, viewport }).promise;
    return await canvas.encode("png");
  } finally {
    // Frees everything pdf.js kept for this PDF
    await loadingTask.destroy();
  }
}
