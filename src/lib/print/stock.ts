// Sticker stock drives layout: choosing a stock resolves its built-in sheet geometry and a
// size-matching template. Geometry/calibration from another stock is never carried over.
import { AVERY_PRESETS, presetLayout, type AveryPreset } from './avery';
import { designPreset, type Layout, type Template } from './model';

export type Calibration = { offsetX: number; offsetY: number; scale: number };
export type SavedVersion = { id: string; state: string; version: number; config: unknown };
export type ResolvedStock = { preset: AveryPreset; config: Template; layout: Layout; versionId: string | null; source: 'saved' | 'current' | 'preset'; calibrated: boolean };

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
export const templateFitsStock = (t: Pick<Template, 'width' | 'height'>, p: AveryPreset) => near(t.width, p.labelW) && near(t.height, p.labelH);
export const stockById = (id: string | undefined) => AVERY_PRESETS.find((p) => p.id === id);
/** Stock whose label size matches the template (prefers the template's own saved productId). */
export function stockForTemplate(t: Template & { sheet?: Layout }): AveryPreset | undefined {
  const own = stockById(t.sheet?.productId);
  if (own && templateFitsStock(t, own)) return own;
  return AVERY_PRESETS.find((p) => templateFitsStock(t, p));
}

export function resolveStock(p: AveryPreset, opts: { versions: SavedVersion[]; current: Template; calibrations: Record<string, Calibration> }): ResolvedStock {
  const fits = (v: SavedVersion) => { const c = v.config as Template & { sheet?: Layout }; return templateFitsStock(c, p) && (!c.sheet?.productId || c.sheet.productId === p.id || !stockById(c.sheet.productId) || templateFitsStock(c, stockById(c.sheet.productId)!)); };
  const ordered = [...opts.versions.filter((v) => v.state === 'published'), ...opts.versions.filter((v) => v.state !== 'published')];
  const saved = ordered.find(fits);
  let config: Template; let source: ResolvedStock['source']; let versionId: string | null = null;
  let savedCal: Calibration | undefined;
  if (saved) {
    const { sheet, ...rest } = saved.config as Template & { sheet?: Layout };
    config = rest as Template; source = 'saved'; versionId = saved.id;
    if (sheet?.productId === p.id) savedCal = { offsetX: sheet.offsetX ?? 0, offsetY: sheet.offsetY ?? 0, scale: sheet.scale ?? 1 };
  } else if (templateFitsStock(opts.current, p)) { config = opts.current; source = 'current'; }
  else { const base = designPreset(p.use, p.labelW, p.labelH); config = { ...base, accent: opts.current.accent, font: opts.current.font, ...(opts.current.logo ? { logo: opts.current.logo } : {}) }; source = 'preset'; }
  const cal = opts.calibrations[p.id] ?? savedCal;
  const layout: Layout = { ...presetLayout(p), ...(cal ?? {}) };
  return { preset: p, config, layout, versionId, source, calibrated: Boolean(cal && (cal.offsetX || cal.offsetY || cal.scale !== 1)) };
}
