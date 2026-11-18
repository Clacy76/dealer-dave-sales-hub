/** Fictional 18-row dealer roster; no employee or live dealership data. */
export const syntheticRoster = Array.from({ length: 18 }, (_, i) => ({
  name: `Test Employee ${i + 1}`,
  title: ["Sales", "F&I", "General Sales Manager", "Sales Manager", "F&I Director", "Porter"][i % 6] ?? "Sales",
  email: `Employee${i + 1}@EXAMPLE.TEST`,
  phone: `214-555-${1000 + i}`,
}));

export async function syntheticRosterPdf() {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica); const page = pdf.addPage([612, 792]);
  page.drawText("SYNTHETIC Test Motors", { x: 28, y: 760, size: 10, font });
  page.drawText("November 18, 2026", { x: 28, y: 740, size: 10, font });
  const positions = [28, 168, 305, 475];
  ["Name", "Role", "Email", "Phone"].forEach((s, i) => page.drawText(s, { x: positions[i] ?? 28, y: 710, size: 10, font }));
  syntheticRoster.forEach((r, i) => [r.name, r.title, r.email, r.phone].forEach((s, j) => page.drawText(s, { x: positions[j] ?? 28, y: 690 - i * 25, size: 8, font })));
  return pdf.save();
}