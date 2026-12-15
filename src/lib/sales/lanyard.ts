// Prints DealerIQ Sales lanyard badges in a reserved browser window: one badge per page at exact physical size,
// or Avery 5390 US Letter sheets with portrait artwork rotated 90° inside each landscape cell.
import QRCode from "qrcode";
import { referenceBadgeInner, referenceBadgeCss } from "./lanyard-reference";
import { AVERY_5390, LANYARD_SIZES, avery5390Layout, salesCardUrl, type LanyardSizeId } from "./card";

export type BadgeData = { token: string; display_name: string; title: string | null; phone: string | null; email: string | null; photo?: string | null; qrUrl?: string; dealershipName?: string; badgeTemplate?: "clay-volkswagen"; badgeBrand?: string; badgeMark?: string };
export type BadgePrintOptions = { copies?: number; startSlot?: number; alignmentTest?: boolean };
const h = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Black-on-white QR with a four-module quiet zone; high error correction survives badge wear. */
export const badgeQrUrl = (url: string) => QRCode.toDataURL(url, { margin: 4, width: 900, errorCorrectionLevel: "Q", color: { dark: "#000000", light: "#ffffff" } });
export const badgeQr = (token: string) => badgeQrUrl(salesCardUrl(token));

const badgeInner = async (c: BadgeData, showPhoto: boolean) => c.badgeTemplate === "clay-volkswagen"
  ? referenceBadgeInner(c, await badgeQrUrl(c.qrUrl ?? salesCardUrl(c.token)))
  : `
    <header><img class="logo" src="" data-logo alt="DealerIQ"/></header>
    ${c.photo && showPhoto ? `<img class="photo" src="${h(c.photo)}" alt=""/>` : ""}<div class="name">${h(c.display_name)}</div>${c.title ? `<div class="title">${h(c.title)}</div>` : ""}
    <div class="qrwrap"><img class="qr${c.photo && showPhoto ? " withphoto" : ""}" src="${await badgeQrUrl(c.qrUrl ?? salesCardUrl(c.token))}" alt="QR code"/></div>
    <div class="cta">${c.qrUrl ? "Scan to open my digital card" : "Scan to talk to D.A.I.V.E."}</div>
    <div class="contact">${[c.phone, c.email].filter(Boolean).map((x) => h(x!)).join("<br/>")}</div>
    <footer>${h(c.dealershipName || "dealeriq.co")}</footer>`;

const badgeCss = (s: { w: number; h: number; small: boolean; sheet: boolean }) => `
.badge { width: ${s.w}in; height: ${s.h}in; overflow: hidden; display: flex; flex-direction: column; align-items: center; text-align: center; background: #fff; color: #0b1730; }
header { width: 100%; flex: none; background: #0b1730; padding: ${s.small ? 0.08 : 0.12}in 0; border-bottom: 0.05in solid #1f6fff; }
.logo { height: ${s.small ? 0.22 : 0.3}in; }
.name { margin-top: ${s.small ? 0.08 : 0.12}in; font-size: ${s.small ? 12 : 17}pt; font-weight: 800; line-height: 1.1; padding: 0 0.1in; max-width: 100%; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: none; }
.name.long { font-size: ${s.small ? 10 : 14}pt; }
.title { font-size: ${s.small ? 7.5 : 10}pt; color: #334155; padding: 0 0.1in; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; flex: none; }
.qrwrap { margin-top: ${s.small ? 0.05 : 0.08}in; background: #fff; flex: none; }
.qr { width: ${s.small ? 1.45 : 1.75}in; height: ${s.small ? 1.45 : 1.75}in; display: block; image-rendering: pixelated; }
.photo { margin-top: 0.08in; width: ${s.sheet ? 0.5 : 0.62}in; height: ${s.sheet ? 0.5 : 0.62}in; border-radius: 50%; object-fit: cover; border: 0.03in solid #1f6fff; flex: none; }
.photo + .name { margin-top: 0.03in; }
.qr.withphoto { width: ${s.sheet ? 1.2 : 1.3}in; height: ${s.sheet ? 1.2 : 1.3}in; }
.cta { font-size: ${s.small ? 8.5 : 11.5}pt; font-weight: 800; color: #0b1730; flex: none; }
.contact { margin-top: 0.03in; font-size: ${s.small ? 6.5 : 8.5}pt; color: #1e293b; line-height: 1.25; padding: 0 0.08in; max-width: 100%; overflow-wrap: anywhere; }
footer { margin-top: auto; width: 100%; flex: none; background: #0b1730; color: #fff; font-size: ${s.small ? 6 : 7.5}pt; padding: 0.05in 0; letter-spacing: 0.06em; }`;

const doc = (title: string, css: string, body: string, logoUrl: string) => `<!doctype html><html><head><meta charset="utf-8"/><title>${title}</title><style>
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: Archivo, Barlow, Arial, sans-serif; }
${css}
</style></head><body>${body.replaceAll('src="" data-logo', `src="${h(logoUrl)}" data-logo`)}</body></html>`;

/** Repeat each card `copies` times (1–80), keeping each rep's copies together. */
const expand = (cards: BadgeData[], copies = 1) => { const n = Math.min(Math.max(Math.trunc(copies) || 1, 1), 80); return cards.flatMap((c) => Array.from({ length: n }, () => c)); };

async function avery5390Html(cards: BadgeData[], logoUrl: string, o: BadgePrintOptions): Promise<string> {
  const A = AVERY_5390;
  const items = o.alignmentTest ? [] : expand(cards, o.copies);
  const placed = avery5390Layout(o.alignmentTest ? 8 : items.length, o.alignmentTest ? 1 : o.startSlot);
  const sheets = Math.max(1, ...placed.map((p) => p.sheet + 1));
  const cells = await Promise.all(placed.map(async (p) => {
    const pos = `left:${p.x}in;top:${p.y}in`;
    if (o.alignmentTest) return { sheet: p.sheet, html: `<div class="cell test" style="${pos}"><div class="art"><b>Slot ${p.slot}</b><span>TOP of badge ↑</span><span>2.21875 × 3.5 in portrait</span></div></div>` };
    const c = items[p.index]!;
    const long = c.display_name.length > 18 ? " long" : "";
    return { sheet: p.sheet, html: `<div class="cell" data-slot="${p.slot}" style="${pos}"><section class="badge art">${(await badgeInner(c, true)).replace('class="name"', `class="name${long}"`)}</section></div>` };
  }));
  const body = Array.from({ length: sheets }, (_, s) => `<div class="sheet">${cells.filter((c) => c.sheet === s).map((c) => c.html).join("")}${o.alignmentTest ? `<p class="note">Avery 5390 alignment test — print on PLAIN paper at Actual size / 100%, headers &amp; footers off, then hold behind a 5390 sheet to a light. Dashed boxes should match the perforations.</p>` : ""}</div>`).join("");
  const css = `@page { size: 8.5in 11in; margin: 0; }
html, body { width: ${A.pageW}in; }
.sheet { position: relative; width: ${A.pageW}in; height: ${A.pageH}in; overflow: hidden; break-after: page; }
.sheet:last-child { break-after: auto; }
.cell { position: absolute; width: ${A.cellW}in; height: ${A.cellH}in; overflow: hidden; }
/* Portrait art (cellH wide × cellW tall) rotated -90°: badge top sits at the cell's left edge; turn the removed insert clockwise to read it. */
.art { position: absolute; left: 0; top: 0; width: ${A.cellH}in; height: ${A.cellW}in; transform-origin: 0 0; transform: translateY(${A.cellH}in) rotate(-90deg); }
.cell.test { outline: 0.01in dashed #1f6fff; outline-offset: -0.005in; }
.test .art { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.1in; font-size: 10pt; color: #0b1730; border-top: 0.08in solid #0b1730; }
.note { position: absolute; left: 0.75in; right: 0.75in; top: 10.2in; margin: 0; font-size: 8pt; text-align: center; color: #334155; }
${badgeCss({ w: A.cellH, h: A.cellW, small: true, sheet: true })}
${referenceBadgeCss(A.cellH, A.cellW)}`;
  return doc("DealerIQ Avery 5390 badges", css, body, logoUrl);
}

export async function badgeHtml(cards: BadgeData[], sizeId: LanyardSizeId, logoUrl: string, o: BadgePrintOptions = {}): Promise<string> {
  if (sizeId === "avery5390") return avery5390Html(cards, logoUrl, o);
  const size = LANYARD_SIZES.find((s) => s.id === sizeId) ?? LANYARD_SIZES[0];
  const small = size.w < 2.5;
  const pages = await Promise.all(expand(cards, o.copies).map(async (c) => `<section class="badge page">${await badgeInner(c, !small)}</section>`));
  const css = `@page { size: ${size.w}in ${size.h}in; margin: 0; }
.page { break-after: page; } .page:last-child { break-after: auto; }
${badgeCss({ w: size.w, h: size.h, small, sheet: false })}
${referenceBadgeCss(size.w, size.h)}`;
  return doc("DealerIQ lanyard badges", css, pages.join(""), logoUrl);
}

/** Call synchronously inside the click so pop-up blockers allow it. */
export function reserveBadgeWindow(): Window {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Your browser blocked the print window. Allow pop-ups for this site.");
  w.document.body.textContent = "Preparing badges…";
  return w;
}
export async function printBadges(w: Window, cards: BadgeData[], sizeId: LanyardSizeId, logoUrl: string, o: BadgePrintOptions = {}) {
  const html = await badgeHtml(cards, sizeId, logoUrl, o);
  w.document.open(); w.document.write(html); w.document.close();
  await Promise.all(Array.from(w.document.images).map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
  w.focus(); w.print();
}
