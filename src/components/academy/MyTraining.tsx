import { useState } from "react";
import { GraduationCap, Search, ExternalLink, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { academyModules, academyUrl, searchAcademy, ACADEMY_BASE } from "@/lib/academy/catalog";

/** My Training: browse/search real Academy courses and open them in Academy. Progress stays in Academy. */
export function MyTraining({ limit = 5, embedded = false }: { limit?: number; embedded?: boolean }) {
  const [q, setQ] = useState("");
  const list = q.trim() ? searchAcademy(q) : academyModules;
  return (
    <section className={embedded ? "" : "overflow-hidden rounded-xl border bg-card shadow-card"} aria-label="My training">
      <div className={embedded ? "flex justify-end" : "flex items-center justify-between border-b bg-kpi-purple/10 px-4 py-3"}>
        {!embedded && <h2 className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-kpi-purple/15 text-kpi-purple"><GraduationCap className="size-4" /></span>My Training</h2>}
        <a href={`${ACADEMY_BASE}/academy`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary hover:underline">Open Academy ↗</a>
      </div>
      <div className={embedded ? "space-y-3 pt-2" : "space-y-3 p-4"}>
        <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search Academy courses" placeholder="Search Academy, e.g. objections, F&I, BDC" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <ul className="space-y-1.5">
          {list.slice(0, limit).map((m) => (
            <li key={m.id}>
              <a href={academyUrl(m.id)} target="_blank" rel="noopener noreferrer" className="group flex items-start justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 transition hover:border-kpi-purple/50 hover:bg-card">
                <span className="min-w-0"><span className="block truncate text-sm font-semibold group-hover:text-primary">{m.title}</span><span className="block text-xs text-muted-foreground">{m.lessons.length} lessons · quiz in Academy</span></span>
                <ExternalLink className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
              </a>
            </li>
          ))}
          {!list.length && <li className="text-sm text-muted-foreground">No Academy course matches.</li>}
        </ul>
        <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
          <p className="flex items-center gap-1 font-semibold text-foreground"><Lock className="size-3" />Progress, certificates & assignments</p>
          <div className="mt-1">Not connected yet. Academy keeps these behind its own sign-in and has no secure connection for DealerIQ 2.0 to read them, so nothing is shown rather than guessed. <Badge variant="outline" className="ml-1">Needs configuration</Badge></div>
        </div>
      </div>
    </section>
  );
}
