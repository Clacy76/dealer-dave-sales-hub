import { PDFDocument } from 'pdf-lib';
import type { Snapshot, PrintItem } from './model';

/** One unchanged design per physical label; never shrink a Letter sheet onto a roll. */
export async function labelPdf(snapshot: Snapshot, render: (item: PrintItem) => Promise<string>): Promise<Uint8Array> {
  const { width, height } = snapshot.template;
  if (![width, height].every(n => Number.isFinite(n) && n >= 25)) throw Error('Invalid label dimensions.');
  if (!snapshot.items.length) throw Error('Select vehicles first.');
  const doc = await PDFDocument.create();
  const mm = 72 / 25.4;
  for (const item of snapshot.items) {
    const image = await doc.embedPng(await render(item));
    const page = doc.addPage([width * mm, height * mm]);
    page.drawImage(image, { x: 0, y: 0, width: width * mm, height: height * mm });
  }
  doc.setTitle(`${snapshot.template_name} v${snapshot.template_version} — individual labels`);
  doc.setSubject('Individual labels at actual size. Match the loaded label dimensions.');
  return doc.save();
}