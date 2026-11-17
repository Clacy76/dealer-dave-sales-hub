/** Pure auto-fit for one text box. Never breaks a word (so prices like "$123,456.00" stay whole), never clips or truncates.
 *  Shrinks from the template size down to MIN_FIT_PT; if the "Label: value" form cannot fit, tries the value alone. */
export const MIN_FIT_PT = 4;
export type Measure = (text: string, pt: number) => number; // width in mm at the given point size
export type FitResult = { ok: true; pt: number; lines: string[]; labelDropped: boolean } | { ok: false };

export function wordWrap(measure: Measure, text: string, pt: number, w: number): string[] | null {
  const lines: string[] = []; let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (measure(word, pt) > w + 0.01) return null; // a word would need splitting
    const next = line ? `${line} ${word}` : word;
    if (measure(next, pt) <= w + 0.01) line = next; else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

export function fitText(measure: Measure, candidates: string[], startPt: number, w: number, h: number, lineHeight = 1.2): FitResult {
  for (let c = 0; c < candidates.length; c++) {
    for (let pt = startPt; pt >= MIN_FIT_PT - 1e-9; pt = Math.round((pt - 0.25) * 100) / 100) {
      const lines = wordWrap(measure, candidates[c]!, pt, w);
      if (lines && lines.length * (pt * 25.4 / 72) * lineHeight <= h + 0.01) return { ok: true, pt, lines, labelDropped: c > 0 };
    }
  }
  return { ok: false };
}
