/** Lazy imports keep camera decoding out of the SSR import graph. */
export async function vinBarcodeReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_39, BarcodeFormat.CODE_128, BarcodeFormat.DATA_MATRIX, BarcodeFormat.QR_CODE, BarcodeFormat.PDF_417]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserMultiFormatReader(hints);
  const decode = reader.decodeFromCanvas.bind(reader);
  // ZXing's canvas luminance rotation retains original dimensions on non-square
  // frames. Rotate the entire canvas explicitly, swapping dimensions, instead.
  reader.decodeFromCanvas = (canvas) => {
    try { return decode(canvas); } catch (firstError) {
      const rotated = canvas.ownerDocument.createElement('canvas');
      rotated.width = canvas.height; rotated.height = canvas.width;
      const context = rotated.getContext('2d'); if (!context) throw firstError;
      context.translate(rotated.width / 2, rotated.height / 2);
      context.rotate(Math.PI / 2);
      context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      try { return decode(rotated); } catch { throw firstError; }
    }
  };
  return reader;
}
