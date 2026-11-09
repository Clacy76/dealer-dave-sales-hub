/** Pure color math for palettes: hex → OKLCH hue/chroma, mapped onto the app's brand/sidebar/accent tokens. */
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export function hexToOklch(hex: string): { l: number; c: number; h: number } {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: (h + 360) % 360 };
}

const r2 = (x: number) => Math.round(x * 1000) / 1000;
/** Main color drives buttons + sidebar; second color drives highlights. Chroma is capped so text stays readable. */
export function paletteVars(main: string, second: string): Record<string, string> {
  const p = hexToOklch(main), a = hexToOklch(second);
  const c = Math.min(p.c, 0.2);
  return {
    "--brand-h": String(Math.round(p.h)), "--brand-c": String(r2(Math.max(c, 0.02))),
    "--side-h": String(Math.round(p.h)), "--side-c": String(r2(Math.min(c * 0.6, 0.12))),
    "--acc-h": String(Math.round(a.h)), "--acc-c": String(r2(Math.min(a.c, 0.17))),
  };
}
