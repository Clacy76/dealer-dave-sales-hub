/** object-contain image rectangle, in CSS pixels; guide uses only real visible image pixels. */
export function cameraImageRect(boxWidth: number, boxHeight: number, sourceWidth: number, sourceHeight: number) {
  if (![boxWidth, boxHeight, sourceWidth, sourceHeight].every(n => Number.isFinite(n) && n > 0)) return null;
  const scale = Math.min(boxWidth / sourceWidth, boxHeight / sourceHeight);
  const width = sourceWidth * scale, height = sourceHeight * scale;
  return { left: (boxWidth - width) / 2, top: (boxHeight - height) / 2, width, height };
}
