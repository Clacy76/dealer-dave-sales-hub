import { parseRosterLines, pdfLines, type PdfWord } from "./roster";

/** Browser-only, private local extraction; no employee document upload or paid OCR. */
export async function readRosterPdf(file: File) {
  if (file.size > 10_000_000) throw new Error("Choose a PDF smaller than 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("Choose a valid PDF file.");
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: bytes });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 50) throw new Error("Choose a roster with 50 pages or fewer.");
    const lines: string[] = [];
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const words: PdfWord[] = content.items.flatMap(item => "str" in item ? [{ str: item.str, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0 }] : []);
      lines.push(...pdfLines(words));
      page.cleanup();
    }
    const rows = parseRosterLines(lines);
    if (!rows.length) throw new Error("No employee rows could be read. Scanned/image-only PDFs are not supported by this roster reader. Export a text PDF, or add employees manually.");
    if (rows.length > 500) throw new Error("Import up to 500 employees at a time.");
    return rows;
  } finally { await task.destroy(); }
}