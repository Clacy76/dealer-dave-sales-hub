import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { usePrefs } from "@/lib/i18n";
import { coverage } from "@/lib/i18n/messages";
import { LANGS, PALETTES, type ThemeMode } from "@/lib/ui-prefs";
import { cn } from "@/lib/utils";

export function PreferencesMenu({ className }: { className?: string }) {
  const { prefs, update, t } = usePrefs();
  const modes: { id: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { id: "light", label: t("prefs.light"), Icon: Sun }, { id: "dark", label: t("prefs.dark"), Icon: Moon }, { id: "system", label: t("prefs.system"), Icon: Monitor },
  ];
  const mode = prefs.theme ?? "system";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("prefs.title")} title={t("prefs.title")} className={className}><Palette /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <p className="font-display text-sm font-bold">{t("prefs.title")}</p>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.mode")}</legend>
          <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {modes.map(({ id, label, Icon }) => (
              <button key={id} role="radio" aria-checked={mode === id} onClick={() => update({ theme: id })}
                className={cn("flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", mode === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="size-4" aria-hidden />{label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.colors")}</legend>
          <div role="radiogroup" className="max-h-56 space-y-0.5 overflow-y-auto">
            <button role="radio" aria-checked={!prefs.palette} onClick={() => update((c) => { const { palette: _p, ...rest } = c; return rest; })}
              className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="h-5 w-8 rounded-md border border-dashed border-border" aria-hidden /><span className="flex-1">{t("prefs.dealerDefault")}</span>{!prefs.palette && <Check className="size-4" aria-hidden />}
            </button>
            {PALETTES.map((p) => (
              <button key={p.id} role="radio" aria-checked={prefs.palette === p.id} onClick={() => update({ palette: p.id })}
                className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex overflow-hidden rounded-md border border-border" aria-hidden>
                  {/* Preview swatches are data, not theme colors. */}
                  <span className="h-5 w-4" style={{ background: p.swatch[0] }} /><span className="h-5 w-4" style={{ background: p.swatch[1] }} />
                </span>
                <span className="flex-1">{p.label}</span>{prefs.palette === p.id && <Check className="size-4" aria-hidden />}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="app-lang" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("prefs.language")}</label>
          <select id="app-lang" value={prefs.lang ?? "en"} onChange={(e) => update({ lang: e.target.value as never })}
            className="h-11 w-full rounded-md border border-input bg-background px-2 text-sm">
            {LANGS.map((l) => { const c = coverage(l.id); return <option key={l.id} value={l.id} lang={l.id}>{l.label}{c < 100 ? ` — ${t("prefs.partial")} ${c}%` : ""}</option>; })}
          </select>
          <p className="mt-1.5 text-xs text-muted-foreground">{t("prefs.note")}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
