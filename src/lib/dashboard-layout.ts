// Pure, user-arrangeable dashboard layout (two columns, ordered blocks).
export type ColumnId = "side" | "main";
export type BlockId = "assistant" | "kpi-messages" | "kpi-followups" | "kpi-appts" | "next" | "spotlight" | "activity" | "quick";
export type DashLayout = { side: BlockId[]; main: BlockId[]; stackKpis: boolean };

export const ALL_BLOCKS: BlockId[] = ["assistant", "kpi-messages", "kpi-followups", "kpi-appts", "next", "spotlight", "activity", "quick"];
export const DEFAULT_LAYOUT: DashLayout = {
  side: ["assistant", "activity", "quick"],
  main: ["kpi-messages", "kpi-followups", "kpi-appts", "next", "spotlight"],
  stackKpis: false,
};

/** Repairs saved layouts: drops unknown/duplicate ids, appends missing blocks. */
export function normalizeLayout(raw: unknown): DashLayout {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<DashLayout>;
  const seen = new Set<BlockId>();
  const clean = (arr: unknown) => (Array.isArray(arr) ? arr : []).filter((b): b is BlockId => ALL_BLOCKS.includes(b as BlockId) && !seen.has(b as BlockId) && (seen.add(b as BlockId), true));
  const side = clean(r.side); const main = clean(r.main);
  if (!side.length && !main.length) return { ...DEFAULT_LAYOUT, side: [...DEFAULT_LAYOUT.side], main: [...DEFAULT_LAYOUT.main] };
  for (const b of ALL_BLOCKS) if (!seen.has(b)) (DEFAULT_LAYOUT.side.includes(b) ? side : main).push(b);
  return { side, main, stackKpis: !!r.stackKpis };
}

function locate(l: DashLayout, id: BlockId): [ColumnId, number] | null {
  for (const c of ["side", "main"] as const) { const i = l[c].indexOf(id); if (i >= 0) return [c, i]; }
  return null;
}

/** Moves a block to a column at index (index clamped). */
export function moveBlock(l: DashLayout, id: BlockId, to: ColumnId, index: number): DashLayout {
  const at = locate(l, id); if (!at) return l;
  const next: DashLayout = { ...l, side: [...l.side], main: [...l.main] };
  next[at[0]].splice(at[1], 1);
  let i = index; if (at[0] === to && at[1] < index) i -= 1;
  i = Math.max(0, Math.min(i, next[to].length));
  next[to].splice(i, 0, id);
  return next;
}

export function nudge(l: DashLayout, id: BlockId, dir: -1 | 1): DashLayout {
  const at = locate(l, id); if (!at) return l;
  const [c, i] = at; const j = i + dir;
  if (j < 0 || j >= l[c].length) return l;
  const arr = [...l[c]]; const tmp = arr[i]!; arr[i] = arr[j]!; arr[j] = tmp;
  return { ...l, [c]: arr };
}

export function switchColumn(l: DashLayout, id: BlockId): DashLayout {
  const at = locate(l, id); if (!at) return l;
  const to: ColumnId = at[0] === "side" ? "main" : "side";
  return moveBlock(l, id, to, l[to].length);
}

/** Groups consecutive scoreboard tiles so they render as one strip. */
export function groupRuns(col: BlockId[]): (BlockId | BlockId[])[] {
  const out: (BlockId | BlockId[])[] = [];
  for (const b of col) {
    const isK = b.startsWith("kpi-"); const last = out[out.length - 1];
    if (isK && Array.isArray(last)) last.push(b); else out.push(isK ? [b] : b);
  }
  return out;
}
