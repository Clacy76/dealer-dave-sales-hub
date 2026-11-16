import { paginate, effectiveBleed, type Snapshot } from './model';
import { renderAny, placement } from './render';

/** Reserve during the click, before any asynchronous rendering or authorized reads. */
export function reservePrintWindow(): Window {
  const target = window.open('', '_blank');
  if (!target) throw new Error('Your browser blocked the print window. Allow pop-ups for this site or download the PDF.');
  target.opener = null;
  target.document.title = 'Preparing DealerIQ stickers';
  target.document.body.textContent = 'Preparing stickers…';
  return target;
}

export async function printSnapshot(target: Window, snapshot: Snapshot, test: boolean, individual: boolean) {
  const { template, layout } = snapshot;
  const bleed = individual ? 0 : effectiveBleed(template, layout);
  const pages = individual
    ? snapshot.items.map(item => [{ item, x: 0, y: 0 }])
    : paginate(snapshot.items, template, layout);
  const doc = target.document;
  doc.body.replaceChildren();
  const style = doc.createElement('style');
  style.textContent = `@page { size: ${individual ? `${template.width}mm ${template.height}mm` : 'Letter'}; margin: 0; }
    body { margin: 0; } .sheet { position: relative; width: ${individual ? template.width : 215.9}mm; height: ${individual ? template.height : 279.4}mm; overflow: hidden; break-after: page; } .sheet:last-child { break-after: auto; } img { position: absolute; }`;
  doc.head.append(style);
  doc.title = `${test ? 'TEST — ' : ''}${snapshot.template_name}`;
  const loaded: Promise<void>[] = [];
  for (const entries of pages) {
    const sheet = doc.createElement('div');
    sheet.className = 'sheet';
    doc.body.append(sheet);
    for (const entry of entries) {
      const canvas = await renderAny(template, entry.item, test, bleed);
      const image = doc.createElement('img');
      const box = individual ? { x: 0, y: 0, w: template.width, h: template.height } : placement(entry, template, layout, bleed);
      image.style.cssText = `left:${box.x}mm;top:${box.y}mm;width:${box.w}mm;height:${box.h}mm`;
      loaded.push(new Promise((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('A sticker could not be loaded for printing.'));
      }));
      image.src = canvas.toDataURL('image/png');
      sheet.append(image);
    }
  }
  await Promise.all(loaded);
  if (target.closed) throw new Error('The print window was closed. Click Print again.');
  target.focus();
  target.print();
}