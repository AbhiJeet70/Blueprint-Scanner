import sharp from "sharp";
import type { Box } from "./types.ts";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_PIXELS = 60_000_000;
const FORMATS = new Set(["png", "jpeg", "webp"]);

/**
 * Check that an upload really is an image, then re-encode it, which drops its metadata.
 * It stays large so that small print is still sharp when a table is cut out.
 */
export async function prepareImage(bytes: Buffer): Promise<Buffer> {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES)
    throw new Error("The image must be smaller than 4 MB.");
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS });
    const { format } = await image.metadata();
    if (!format || !FORMATS.has(format)) throw new Error("format");
    return await image
      .rotate()
      .flatten({ background: "#fff" })
      .resize({ width: 5000, height: 5000, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    throw new Error("That file could not be read as a PNG, JPEG or WebP image.");
  }
}

/** A smaller copy of the whole page, for finding tables. */
export const overview = (image: Buffer) =>
  sharp(image)
    .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();

export const FULL_PAGE: Box = { left: 0, top: 0, right: 1000, bottom: 1000 };

/** Is the longest side of this region under half of the page's? Then a crop at least doubles its print. */
export async function isSmall(image: Buffer, { left, top, right, bottom }: Box): Promise<boolean> {
  const { width, height } = await sharp(image).metadata();
  return Math.max((right - left) * width, (bottom - top) * height) < 500 * Math.max(width, height);
}

/** Cut a region out of the full-size page and enlarge it if it is small. */
export async function cropImage(image: Buffer, box: Box, margin = 0): Promise<Buffer> {
  const { width, height } = await sharp(image).metadata();
  const span = (from: number, to: number, size: number) => {
    const start = Math.min(size - 8, Math.max(0, Math.floor(((from - margin) / 1000) * size)));
    const end = Math.min(size, Math.ceil(((to + margin) / 1000) * size));
    return [start, Math.min(size - start, Math.max(8, end - start))] as const;
  };
  const [left, cropWidth] = span(box.left, box.right, width);
  const [top, cropHeight] = span(box.top, box.bottom, height);
  return sharp(image)
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .resize({ width: 2000, height: 2000, fit: "inside" })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** A small copy of a crop, to show in the list of steps. */
export const thumbnail = (image: Buffer) =>
  sharp(image).resize({ width: 640, height: 400, fit: "inside" }).jpeg({ quality: 75 }).toBuffer();

export const toDataUrl = (image: Buffer) => `data:image/jpeg;base64,${image.toString("base64")}`;
