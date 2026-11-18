import { Button } from "@/components/ui/button";
import type { DashboardTheme } from "@/lib/ui-prefs";

export function DashboardThemeToggle({ value, onChange }: { value: DashboardTheme; onChange: (v: DashboardTheme) => void }) {
  return (
    <div role="radiogroup" aria-label="Dashboard style" className="dash-style-toggle">
      {(["modern", "tower"] as const).map((v) => <Button variant="ghost" key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{v === "modern" ? "Modern" : "Sales Tower"}</Button>)}
    </div>
  );
}