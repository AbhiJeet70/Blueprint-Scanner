const LIMIT = 4 * 1024 * 1024;
const LONGEST = 4000;

/** Make a photo small enough to upload, keeping it as large as the limit allows. */
export async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (file.size <= LIMIT && longest <= LONGEST) return file;
    for (const size of [LONGEST, 3200, 2500, 1800]) {
      const scale = Math.min(1, size / longest);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
      if (blob && blob.size <= LIMIT) return blob;
    }
    throw new Error("too large");
  } finally {
    bitmap.close();
  }
}
