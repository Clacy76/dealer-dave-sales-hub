// Browser-only: decode, center-crop to square, resize to 640px JPEG (strips EXIF/location). Keeps uploads small and consistent.
import { fitWithin } from "./card";

export async function prepareCardPhoto(file: File, max = 640): Promise<Blob> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("This photo format can't be read here. Try a JPG or PNG."); }
  const side = Math.min(bmp.width, bmp.height);
  const out = fitWithin(side, side, max);
  const canvas = document.createElement("canvas");
  canvas.width = out.w; canvas.height = out.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Photo could not be processed.");
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out.w, out.h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error("Photo could not be processed.");
  if (blob.size > 2 * 1024 * 1024) throw new Error("Photo is still too large after resizing.");
  return blob;
}
