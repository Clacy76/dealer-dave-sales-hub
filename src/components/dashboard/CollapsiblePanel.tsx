import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import { isOpen, prefsKey, readPrefs, type PanelPrefs } from "@/lib/panel-prefs";

type Ctx = { userId: string; prefs: PanelPrefs; set: (id: string, open: boolean) => void; setAll: (open: boolean) => void; register: (id: string) => () => void };
const PrefsCtx = createContext<Ctx | null>(null);
export const usePanelPrefs = () => useContext(PrefsCtx);

export function PanelPrefsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const parent = useContext(PrefsCtx);
  const [prefs, setPrefs] = useState<PanelPrefs>({});
  const ids = useRef(new Set<string>());
  useEffect(() => { setPrefs(readPrefs(localStorage.getItem(prefsKey(userId)))); }, [userId]);
  const save = (n: PanelPrefs) => { localStorage.setItem(prefsKey(userId), JSON.stringify(n)); return n; };
  const set = (id: string, open: boolean) => setPrefs((p) => save({ ...p, [id]: open }));
  const setAll = (open: boolean) => setPrefs((p) => save({ ...p, ...Object.fromEntries([...ids.current].map((i) => [i, open])) }));
  const register = (id: string) => { ids.current.add(id); return () => { ids.current.delete(id); }; };
  // Nested providers for the same user share the outer store so Expand/Collapse all reaches every card.
  if (parent && parent.userId === userId) return <>{children}</>;
  return <PrefsCtx.Provider value={{ userId, prefs, set, setAll, register }}>{children}</PrefsCtx.Provider>;
}

export const TONE = {
  blue: { chip: "bg-kpi-blue/15 text-kpi-blue", bar: "bg-kpi-blue" },
  teal: { chip: "bg-kpi-teal/15 text-kpi-teal", bar: "bg-kpi-teal" },
  green: { chip: "bg-kpi-green/15 text-kpi-green", bar: "bg-kpi-green" },
  amber: { chip: "bg-kpi-amber/20 text-kpi-amber", bar: "bg-kpi-amber" },
  violet: { chip: "bg-kpi-purple/15 text-kpi-purple", bar: "bg-kpi-purple" },
  red: { chip: "bg-destructive/15 text-destructive", bar: "bg-destructive" },
} as const;
export type Tone = keyof typeof TONE;

/** Dashboard card with a chevron header. Collapsed shows the one-line summary; state persists per user. */
export function CollapsiblePanel({ id, title, icon, tone = "blue", summary, action, urgent = false, defaultOpen = true, dark = false, children }: {
  id: string; title: string; icon: ReactNode; tone?: Tone; summary?: ReactNode; action?: ReactNode; urgent?: boolean; defaultOpen?: boolean; dark?: boolean; children: ReactNode;
}) {
  const ctx = useContext(PrefsCtx);
  const [local, setLocal] = useState(defaultOpen);
  const open = ctx ? isOpen(ctx.prefs, id, defaultOpen, urgent) : urgent || local;
  const bodyId = useId();
  useEffect(() => ctx?.register(id), [ctx?.register, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { if (urgent) return; ctx ? ctx.set(id, !open) : setLocal(!open); };
  return (
    <section data-crm-surface={urgent ? "urgent-panel" : "panel"} aria-label={title} className={cn("group/panel relative overflow-hidden rounded-2xl border shadow-card transition-shadow motion-reduce:transition-none hover:shadow-lift", dark ? "border-sidebar-border bg-sidebar text-sidebar-accent-foreground" : "bg-card", urgent && "ring-2 ring-destructive/40")}>
      <span data-paint-tone={urgent ? "red" : tone} className={cn("paint-accent absolute inset-y-0 left-0 w-1", urgent ? TONE.red.bar : TONE[tone].bar)} aria-hidden />
      <div className="paint-panel-header flex items-center gap-3 py-3 pl-5 pr-3">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId} aria-disabled={urgent || undefined}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", urgent ? TONE.red.chip : TONE[tone].chip)}>{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-base font-bold">{title}</span>
            {summary && <span className={cn("block truncate text-xs", dark ? "text-sidebar-foreground" : "text-muted-foreground", urgent && "font-semibold text-destructive")}>{summary}</span>}
          </span>
          {urgent ? <span className="flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold uppercase text-destructive-foreground"><Pin className="size-3" />Pinned</span>
            : <ChevronDown className={cn("size-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none", open ? "rotate-180" : "", dark ? "text-sidebar-foreground" : "text-muted-foreground")} aria-hidden />}
          <span className="sr-only">{urgent ? "Pinned open while handoffs are waiting" : open ? "Collapse" : "Expand"}</span>
        </button>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div id={bodyId} className={cn("grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")} inert={!open || undefined}>
        <div className="min-h-0 overflow-hidden"><div className={cn("border-t px-5 pb-5 pt-4", dark && "border-sidebar-border")}>{children}</div></div>
      </div>
    </section>
  );
}
