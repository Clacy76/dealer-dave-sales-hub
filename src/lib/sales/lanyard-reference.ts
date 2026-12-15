import type { BadgeData } from "./lanyard";
const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const icons = [
  ["Save<br/>contact", '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 16v-1a3 3 0 0 1 6 0v1m3-7h3m-3 4h3"/>'],
  ["Call<br/>me", '<path d="m5 3 4 4-2 3a13 13 0 0 0 7 7l3-2 4 4-2 3C10 23 1 14 2 5Z"/>'],
  ["Text<br/>me", '<path d="M4 4h16v13H9l-5 4Z"/><path d="M8 9h8m-8 4h5"/>'],
  ["Email<br/>me", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>'],
  ["Schedule<br/>a visit", '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18m-13 4h2m4 0h2"/>'],
];

/** Reference artwork only: every QR is still generated from the existing authorized card URL. */
export function referenceBadgeInner(card: BadgeData, qr: string): string {
  const brand = escape(card.badgeBrand ?? "");
  return `<div class="reference-design">
    <div class="reference-header"><div class="reference-wordmark">Clay Cooley</div><div class="reference-make">${card.badgeMark ? `<img src="${escape(card.badgeMark)}" alt="Volkswagen"/>` : ""}<span>VOLKSWAGEN</span></div></div>
    <div class="reference-name" style="--name-size: ${card.display_name.length > 45 ? 6.5 : card.display_name.length > 25 ? 9 : 13}">${escape(card.display_name)}</div>
    <div class="reference-role" style="--role-size: ${ (card.title?.length ?? 0) > 35 ? 5.5 : 8 }"><span>${escape(card.title || "Sales")}</span></div>
    <div class="reference-dealer">${brand}</div>
    <div class="reference-qr"><img class="qr" src="${qr}" alt="QR code"/></div>
    <div class="reference-cta">SCAN TO CONNECT<br/>WITH <strong>DAVE</strong></div>
    <div class="reference-actions">${icons.map(([label, path]) => `<div><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${path}</svg></span><b>${label}</b></div>`).join("")}</div>
    <div class="reference-footer"><div class="reference-iq">DEALER<span>IQ</span></div><b>SMARTER CONNECTIONS. STRONGER SALES.</b></div>
    <div class="reference-bottom">PEOPLE DRIVEN. TECHNOLOGY POWERED.</div>
  </div>`;
}

/** Physical proportions scale together for CR80, 3×4 and the existing rotated Avery insert. */
export function referenceBadgeCss(w: number, height: number): string {
  const scale = Math.min(w / 2.21875, height / 3.5) * 0.9;
  return `.reference-design { --badge-paper: #fff; --badge-ink: #142232; --badge-blue: #147db4; --badge-iq: #be322f; width: 100%; height: 100%; line-height: 1; color: var(--badge-ink); background: var(--badge-paper); border: ${0.014 * scale}in solid var(--badge-blue); display: flex; flex-direction: column; align-items: center; text-align: center; }
.reference-header { width: 100%; height: ${0.73 * scale}in; flex: none; color: var(--badge-paper); background: linear-gradient(135deg, var(--badge-blue) 12%, var(--badge-ink) 12%, var(--badge-ink) 85%, var(--badge-blue) 85%); padding: ${0.045 * scale}in; }
.reference-wordmark { font: italic 800 ${25 * scale}pt Georgia, serif; line-height: 1.05; }
.reference-make { margin-top: ${0.04 * scale}in; display: flex; justify-content: center; align-items: center; gap: ${0.06 * scale}in; font-size: ${10 * scale}pt; font-weight: 800; letter-spacing: 0.04em; }
.reference-make img { width: ${0.22 * scale}in; height: ${0.22 * scale}in; object-fit: contain; }
.reference-name { margin: ${0.08 * scale}in ${0.04 * scale}in 0; font-size: calc(var(--name-size) * 1pt * ${scale}); font-weight: 900; text-transform: uppercase; line-height: 1.04; overflow-wrap: anywhere; }
.reference-role { width: 85%; display: flex; align-items: center; gap: ${0.05 * scale}in; font-size: calc(var(--role-size) * 1pt * ${scale}); font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; line-height: 1.1; margin-top: ${0.025 * scale}in; }
.reference-role::before, .reference-role::after { content: ''; height: ${0.01 * scale}in; background: var(--badge-blue); flex: 1; }
.reference-role span { max-width: 85%; overflow-wrap: anywhere; }
.reference-dealer { font-size: ${7.5 * scale}pt; font-weight: 800; text-transform: uppercase; padding: ${0.025 * scale}in ${0.03 * scale}in 0; }
.reference-qr { flex: none; margin-top: ${0.015 * scale}in; }
.reference-design .qr { width: ${1.05 * scale}in; height: ${1.05 * scale}in; }
.reference-cta { width: 100%; text-align: center; font-size: ${6.4 * scale}pt; font-weight: 800; line-height: 1.15; }
.reference-cta strong { color: var(--badge-blue); }
.reference-actions { width: 95%; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); margin-top: auto; padding: ${0.04 * scale}in 0; border-bottom: ${0.013 * scale}in solid var(--badge-blue); }
.reference-actions > div { border-right: 1px solid var(--badge-blue); }
.reference-actions > div:last-child { border: 0; }
.reference-actions span { display: flex; align-items: center; justify-content: center; width: ${0.27 * scale}in; height: ${0.27 * scale}in; margin: 0 auto ${0.025 * scale}in; border-radius: 50%; background: var(--badge-ink); color: var(--badge-paper); }
.reference-actions svg { width: 65%; height: 65%; }
.reference-actions b { display: block; font-size: ${4.6 * scale}pt; text-transform: uppercase; line-height: 1.15; }
.reference-footer { width: 100%; padding: ${0.025 * scale}in 0; }
.reference-iq { font-size: ${21 * scale}pt; font-weight: 900; letter-spacing: -0.05em; line-height: 1; }
.reference-iq span { color: var(--badge-iq); }
.reference-footer > b { display: block; margin-top: ${0.025 * scale}in; font-size: ${4.9 * scale}pt; letter-spacing: 0.03em; }
.reference-bottom { width: 100%; background: var(--badge-ink); color: var(--badge-paper); font-size: ${4.5 * scale}pt; letter-spacing: 0.05em; padding: ${0.04 * scale}in 0; flex: none; }`;
}
