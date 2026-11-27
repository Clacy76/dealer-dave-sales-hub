// Prints DealerIQ Sales lanyard badges in a reserved browser window (one badge per page, exact physical size).
import QRCode from "qrcode";
import { LANYARD_SIZES, salesCardUrl, type LanyardSizeId } from "./card";

export type BadgeData = { token: string; display_name: string; title: string | null; phone: string | null; email: string | null; photo?: string | null };
const h = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Black-on-white QR with a four-module quiet zone; high error correction survives badge wear. */
export const badgeQr = (token: string) => QRCode.toDataURL(salesCardUrl(token), { margin: 4, width: 900, errorCorrectionLevel: "Q", color: { dark: "#000000", light: "#ffffff" } });

export async function badgeHtml(cards: BadgeData[], sizeId: LanyardSizeId, logoUrl: string): Promise<string> {
  const size = LANYARD_SIZES.find((s) => s.id === sizeId) ?? LANYARD_SIZES[0];
  const small = size.w < 2.5;
  const pages = await Promise.all(cards.map(async (c) => `<section class="badge">
    <header><img class="logo" src="${h(logoUrl)}" alt="DealerIQ"/></header>
    ${c.photo && !small ? `<img class="photo" src="${h(c.photo)}" alt=""/>` : ""}<div class="name">${h(c.display_name)}</div>${c.title ? `<div class="title">${h(c.title)}</div>` : ""}
    <div class="qrwrap"><img class="qr${c.photo && !small ? " withphoto" : ""}" src="${await badgeQr(c.token)}" alt="QR code"/></div>
    <div class="cta">Scan to talk to D.A.I.V.E.</div>
    <div class="contact">${[c.phone, c.email].filter(Boolean).map((x) => h(x!)).join("<br/>")}</div>
    <footer>dealeriq.co</footer></section>`));
  return `<!doctype html><html><head><meta charset="utf-8"/><title>DealerIQ lanyard badges</title><style>
@page { size: ${size.w}in ${size.h}in; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: Archivo, Barlow, Arial, sans-serif; }
.badge { width: ${size.w}in; height: ${size.h}in; overflow: hidden; break-after: page; display: flex; flex-direction: column; align-items: center; text-align: center; background: #fff; color: #0b1730; }
.badge:last-child { break-after: auto; }
header { width: 100%; background: #0b1730; padding: ${small ? 0.08 : 0.12}in 0; border-bottom: 0.05in solid #1f6fff; }
.logo { height: ${small ? 0.22 : 0.3}in; }
.name { margin-top: ${small ? 0.08 : 0.12}in; font-size: ${small ? 12 : 17}pt; font-weight: 800; line-height: 1.1; padding: 0 0.1in; }
.title { font-size: ${small ? 7.5 : 10}pt; color: #334155; }
.qrwrap { margin-top: ${small ? 0.05 : 0.08}in; background: #fff; }
.qr { width: ${small ? 1.45 : 1.75}in; height: ${small ? 1.45 : 1.75}in; display: block; image-rendering: pixelated; }
.photo { margin-top: 0.08in; width: 0.62in; height: 0.62in; border-radius: 50%; object-fit: cover; border: 0.03in solid #1f6fff; }
.photo + .name { margin-top: 0.03in; }
.qr.withphoto { width: 1.3in; height: 1.3in; }
.cta { font-size: ${small ? 8.5 : 11.5}pt; font-weight: 800; color: #0b1730; }
.contact { margin-top: 0.03in; font-size: ${small ? 6.5 : 8.5}pt; color: #1e293b; line-height: 1.25; }
footer { margin-top: auto; width: 100%; background: #0b1730; color: #fff; font-size: ${small ? 6 : 7.5}pt; padding: 0.05in 0; letter-spacing: 0.06em; }
</style></head><body>${pages.join("")}</body></html>`;
}

/** Call synchronously inside the click so pop-up blockers allow it. */
export function reserveBadgeWindow(): Window {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Your browser blocked the print window. Allow pop-ups for this site.");
  w.document.body.textContent = "Preparing badges…";
  return w;
}
export async function printBadges(w: Window, cards: BadgeData[], sizeId: LanyardSizeId, logoUrl: string) {
  const html = await badgeHtml(cards, sizeId, logoUrl);
  w.document.open(); w.document.write(html); w.document.close();
  await Promise.all(Array.from(w.document.images).map((img) => img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; })));
  w.focus(); w.print();
}
