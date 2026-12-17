import { createFileRoute, Link } from "@tanstack/react-router";
import { isDealerManager } from "@/lib/team/roles";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, Download, ExternalLink, FileArchive, Printer, Search } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { myMembershipsQuery, isPlatformAdminQuery } from "@/lib/queries";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { GUIDES, TOPICS, SCREENSHOTS_ZIP, audiencesFor, visibleFor, searchTopics, toolNeedsConsultant, type DocStatus, type Topic } from "@/lib/docs/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/manuals")({
  validateSearch: (search: Record<string, unknown>): { d?: string } => (typeof search["d"] === "string" && /^[0-9a-f-]{36}$/.test(search["d"]) ? { d: search["d"] } : {}),
  head: () => ({
    meta: [
      { title: "Tools & Manuals — DealerIQ 2.0" },
      { name: "description", content: "Searchable DealerIQ 2.0 help: role guides, quick starts, tool shortcuts, screenshots and printable PDFs." },
      { property: "og:title", content: "Tools & Manuals — DealerIQ 2.0" },
      { property: "og:description", content: "DealerIQ 2.0 documentation hub." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ManualsHub,
});

const STATUS_STYLE: Record<DocStatus, string> = {
  Working: "border-success/40 bg-success/10 text-success",
  Beta: "border-primary/40 bg-primary/10 text-primary",
  "Test mode": "border-warning/40 bg-warning/10 text-warning",
  "Needs setup": "border-warning/40 bg-warning/10 text-warning",
  "Not enabled": "border-destructive/40 bg-destructive/10 text-destructive",
};
function StatusBadge({ s }: { s: DocStatus }) {
  return <Badge variant="outline" className={`whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide ${STATUS_STYLE[s]}`}>{s}</Badge>;
}

function ManualsHub() {
  const { user } = useAuth();
  const memberships = useQuery(myMembershipsQuery(user?.id ?? ""));
  const admin = useQuery(isPlatformAdminQuery(user?.id ?? ""));
  const rows = memberships.data ?? [];
  const search = Route.useSearch();
  const [dealerId, setDealerId] = useState<string | null>(search.d ?? null);
  const current = rows.find((r) => r.dealership_id === dealerId) ?? rows[0];
  const roles = current ? rows.filter((r) => r.dealership_id === current.dealership_id).map((r) => r.role as string) : [];
  const aud = audiencesFor(roles, admin.data === true);
  const guides = visibleFor(GUIDES, aud);
  const topics = visibleFor(TOPICS, aud);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [open, setOpen] = useState<Topic | null>(null);
  const cats = useMemo(() => ["All", ...Array.from(new Set(topics.map((t) => t.category)))], [topics]);
  const shown = searchTopics(topics, q).filter((t) => cat === "All" || t.category === cat);
  const backTo = current ? (roles.includes("consultant") && roles.length === 1 ? "/c/$dealershipId" : "/d/$dealershipId") : null;
  const loading = memberships.isLoading || admin.isLoading;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/60 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            {backTo && current ? (
              <Button asChild variant="ghost" size="sm"><Link to={backTo} params={{ dealershipId: current.dealership_id }}><ArrowLeft /> Back to workspace</Link></Button>
            ) : (
              <Button asChild variant="ghost" size="sm"><Link to="/app" search={{ switch: false }}><ArrowLeft /> Workspaces</Link></Button>
            )}
          </div>
          {rows.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Dealership
              <select className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" value={current?.dealership_id ?? ""} onChange={(e) => setDealerId(e.target.value)}>
                {Array.from(new Map(rows.map((r) => [r.dealership_id, r])).values()).map((r) => (
                  <option key={r.dealership_id} value={r.dealership_id}>{r.dealerships?.name ?? "Dealership"}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">DealerIQ 2.0 · Version 2.0.0 · Updated November 10, 2026</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Tools &amp; Manuals</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Guides for your role, quick starts and shortcuts to the screens you use.{" "}
          {roles.length > 0 && <>Showing help for <span className="font-medium text-foreground">{roles.map((r) => ROLE_LABELS[r as DealershipRole] ?? r).join(", ")}</span>{admin.data ? " and platform administration" : ""}.</>}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Preview documentation. Screens shown use the fictional QA Synthetic Motors test dealership. Labels show what works today.</p>
        <p className="mt-2 text-xs text-muted-foreground">Help topics updated December 17, 2026: SFTP connection list, read-only testing, Import now, once-daily sync, security safeguards and private CARFAX/trade-in files. These instructions supersede older feed instructions in the PDF guides and screenshots; importing still requires approval and release.</p>

        <section aria-labelledby="guides" className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="guides" className="text-lg font-semibold">Guides for you</h2>
            <Button asChild variant="outline" size="sm"><a href={SCREENSHOTS_ZIP} download><FileArchive /> All screenshots (ZIP)</a></Button>
          </div>
          {loading ? <p className="mt-4 text-sm text-muted-foreground" role="status">Loading your guides…</p> : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((g) => (
                <article key={g.id} className="flex flex-col rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center gap-2 text-muted-foreground"><BookOpen className="size-5" /><span className="text-xs uppercase tracking-wider">PDF · {g.pages} pages</span></div>
                  <h3 className="mt-3 font-semibold">{g.title}</h3>
                  <p className="mt-1 flex-1 text-sm text-muted-foreground">{g.summary}</p>
                  <div className="mt-4 flex gap-2">
                    <Button asChild size="sm"><a href={g.url} target="_blank" rel="noreferrer"><ExternalLink /> Open</a></Button>
                    <Button asChild size="sm" variant="outline"><a href={g.url} download><Download /> Download</a></Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="topics" className="mt-14">
          <h2 id="topics" className="text-lg font-semibold">Quick starts &amp; help topics</h2>
          <div className="relative mt-4 max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search help topics" placeholder="Search — try “QR”, “invite”, “printer”, “voice”" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Topic categories">
            {cats.map((c) => (
              <Button key={c} role="tab" aria-selected={cat === c} size="sm" variant={cat === c ? "default" : "outline"} onClick={() => setCat(c)} className="h-8 rounded-full">{c}</Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="mt-8 text-sm text-muted-foreground">No topics match “{q}”. Try a shorter word.</p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {shown.map((t) => (
                <article key={t.id} className="overflow-hidden rounded-xl border border-border bg-card">
                  {t.image && (
                    <button type="button" onClick={() => setOpen(t)} className="block w-full border-b border-border bg-muted/40" aria-label={`View screenshot: ${t.title}`}>
                      <img src={t.image} alt={`${t.title} screen`} loading="lazy" className={t.phone ? "mx-auto h-56 object-contain py-3" : "aspect-[16/9] w-full object-contain object-top"} />
                    </button>
                  )}
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground">{t.category}</p><h3 className="mt-1 font-semibold">{t.title}</h3></div>
                      <StatusBadge s={t.status} />
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{t.summary}</p>
                    {t.steps.length > 0 && (
                      <ol className="mt-3 space-y-1.5 text-sm">
                        {t.steps.map((s, i) => (
                          <li key={i} className="flex gap-2"><span className="flex size-5 shrink-0 items-center justify-center rounded bg-secondary text-[11px] font-semibold text-secondary-foreground">{i + 1}</span><span>{s}</span></li>
                        ))}
                      </ol>
                    )}
                    {t.tool && current && (!toolNeedsConsultant(t.tool) || roles.includes("consultant") || isDealerManager(roles)) && (
                      <Button asChild size="sm" variant="secondary" className="mt-4"><Link to={t.tool} params={{ dealershipId: current.dealership_id }}>Open tool <ExternalLink /></Link></Button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-14 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground print:hidden">
          <p className="flex items-center gap-2 font-medium text-foreground"><Printer className="size-4" /> Printing</p>
          <p className="mt-1">Open a PDF and use your browser's Print command, or print this page — the header is hidden on paper.</p>
        </section>
      </main>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader><DialogTitle>{open?.title}</DialogTitle><DialogDescription>Screenshot from the DealerIQ 2.0 preview (fictional test dealership).</DialogDescription></DialogHeader>
          {open?.image && <img src={open.image} alt={`${open.title} screen`} className="max-h-[75vh] w-full rounded-md object-contain" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
