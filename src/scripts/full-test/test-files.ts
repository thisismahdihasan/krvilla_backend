import sharp from "sharp";

// A plain green picture in the size of an NID card, made on the spot, so no real NID is ever used
export function testPhoto(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 400, channels: 3, background: "#1E5B4B" } })
    .png()
    .toBuffer();
}

// Every PDF file starts with "%PDF", every PNG picture with these 8 bytes
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 4).toString("latin1") === "%PDF";
}

export function isPng(bytes: Buffer): boolean {
  return bytes.subarray(0, 8).equals(PNG_SIGNATURE);
}
