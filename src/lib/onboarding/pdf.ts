import { PDFDocument, StandardFonts } from "pdf-lib";

/** Locally generated review copy; never described as provider-approved e-sign evidence. */
export async function downloadSetupPdf(text: string, filename: string, evidence?: { id: string; sha256: string; created_at: string }) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const source = `${text}${evidence ? `\n\nSetup acknowledgement ID: ${evidence.id}\nPrepared: ${evidence.created_at}\nSHA-256: ${evidence.sha256}` : ""}`;
  let page = doc.addPage([612, 792]); let y = 742;
  for (const paragraph of source.replace(/[^\x20-\x7e\n]/g, "-").split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      if (font.widthOfTextAtSize(`${line} ${word}`, 10) > 508) {
        if (y < 60) { page = doc.addPage([612, 792]); y = 742; }
        page.drawText(line, { x: 52, y, size: 10, font }); y -= 16; line = word;
      } else line += `${line ? " " : ""}${word}`;
    }
    if (y < 60) { page = doc.addPage([612, 792]); y = 742; }
    page.drawText(line, { x: 52, y, size: 10, font: line.startsWith("DealerIQ") ? bold : font }); y -= 20;
  }
  const bytes = await doc.save();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}