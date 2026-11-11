import { Check, Languages, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePrefs } from "@/lib/i18n";
import { coverage } from "@/lib/i18n/messages";
import { LANGS, PALETTES, type ThemeMode } from "@/lib/ui-prefs";
import { cn } from "@/lib/utils";

function CustomColorPicker() {
  const { prefs, update } = usePrefs();
  const cur = prefs.custom ?? { main: "#1f4fa0", second: "#f5b400" };
  const active = prefs.palette === "custom";
  const set = (k: "main" | "second", v: string) => update((c) => ({ ...c, palette: "custom", custom: { ...cur, ...c.custom, [k]: v } }));
  return <div className={cn("w-full min-w-0 overflow-hidden rounded-md border p-2", active && "border-primary")}>
    <p className="mb-2 flex items-center justify-between text-sm font-medium">Custom colors{active && <Check className="size-4" aria-hidden />}</p>
    <div className="grid min-w-0 grid-cols-2 gap-2">
      {([["main", "Main color"], ["second", "Highlight"]] as const).map(([k, l]) => (
        <label key={k} className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-border bg-muted/40 px-2 text-xs">
          <input type="color" aria-label={l} value={cur[k]} onChange={(e) => set(k, e.target.value)} className="h-8 w-8 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0.5" /><span className="truncate">{l}</span>
        </label>
      ))}
    </div>
    {!active && <Button variant="outline" size="sm" className="mt-2 box-border w-full min-w-0 justify-center" onClick={() => update((c) => ({ ...c, palette: "custom", custom: cur }))}>Use custom colors</Button>}
  </div>;
}

export function PreferencesMenu({ className, section }: { className?: string; section?: "language" | "colors" | "mode" }) {
  const { prefs, update, t } = usePrefs();
  const modes: { id: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { id: "light", label: t("prefs.light"), Icon: Sun }, { id: "dark", label: t("prefs.dark"), Icon: Moon }, { id: "system", label: t("prefs.system"), Icon: Monitor },
  ];
  const mode = prefs.theme ?? "system";
  const label = section === "language" ? t("prefs.language") : section === "colors" ? t("prefs.colors") : section === "mode" ? t("prefs.mode") : t("prefs.title");
  const TriggerIcon = section === "language" ? Languages : section === "mode" ? (mode === "dark" ? Moon : mode === "light" ? Sun : Monitor) : Palette;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} title={label} className={cn("size-11", className)}><TriggerIcon /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4 overflow-x-hidden">
        <p className="font-display text-sm font-bold">{label}</p>
        {(!section || section === "mode") && <fieldset>
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.mode")}</legend>
          <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {modes.map(({ id, label, Icon }) => (
              <Button variant="ghost" key={id} role="radio" aria-checked={mode === id} onClick={() => update({ theme: id })}
                className={cn("flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", mode === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="size-4" aria-hidden />{label}
              </Button>
            ))}
          </div>
        </fieldset>}
        {(!section || section === "colors") && <fieldset className="min-w-0">
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.colors")}</legend>
          <CustomColorPicker />
          <div role="radiogroup" aria-label="Color sets" className="mt-2 max-h-72 space-y-0.5 overflow-y-auto">
            <Button variant="ghost" role="radio" aria-checked={!prefs.palette} onClick={() => update((c) => { const { palette: _p, ...rest } = c; return rest; })}
              className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="h-5 w-8 rounded-md border border-dashed border-border" aria-hidden /><span className="flex-1">{t("prefs.dealerDefault")}</span>{!prefs.palette && <Check className="size-4" aria-hidden />}
            </Button>
            {PALETTES.map((p, i) => (
              <div key={p.id}>{"group" in p && !("group" in PALETTES[i - 1]!) && <p className="mt-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Football team colors</p>}
              <Button variant="ghost" key={p.id} role="radio" aria-checked={prefs.palette === p.id} onClick={() => update({ palette: p.id })}
                className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex overflow-hidden rounded-md border border-border" aria-hidden>
                  {/* Preview swatches are data, not theme colors. */}
                  <span className="h-5 w-4" style={{ background: p.swatch[0] }} /><span className="h-5 w-4" style={{ background: p.swatch[1] }} />
                </span>
                <span className="flex-1">{p.label}</span>{prefs.palette === p.id && <Check className="size-4" aria-hidden />}
              </Button></div>
            ))}
          </div>
        </fieldset>}
        {(!section || section === "language") && <div>
          <label htmlFor="app-lang" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.language")}</label>
          <select id="app-lang" value={prefs.lang ?? "en"} onChange={(e) => update({ lang: e.target.value as never })}
            className="h-11 w-full rounded-md border border-input bg-background px-2 text-sm">
            {LANGS.map((l) => { const c = coverage(l.id); return <option key={l.id} value={l.id} lang={l.id}>{l.label}{c < 100 ? ` — ${t("prefs.partial")} ${c}%` : ""}</option>; })}
          </select>
          <p className="mt-1.5 text-xs text-muted-foreground">{t("prefs.note")}</p>
        </div>}
      </PopoverContent>
    </Popover>
  );
}
