import { Wrench } from "lucide-react";
import type { ServiceTraffic } from "@/lib/traffic/traffic";

/**
 * Service QR: scans and guest visits from service signs, apart from Showroom QR, by where the sign sits.
 * `data` is null while separate counting is not switched on; then no numbers are shown at all, never zeros.
 */
export function ServiceQrTraffic({ data, loading = false, onView }: { data: ServiceTraffic | null; loading?: boolean; onView?: () => void }) {
  return <section aria-labelledby="service-qr-h" className="rounded-xl border bg-card p-4 shadow-sm">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
      <h2 id="service-qr-h" className="flex min-w-0 items-center gap-2 font-display text-sm font-bold"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-kpi-amber/20 text-kpi-amber"><Wrench className="size-4" /></span><span className="truncate">Service QR</span></h2>
      {data && onView && <button type="button" onClick={onView} className="min-h-9 shrink-0 text-xs font-semibold text-primary underline-offset-2 hover:underline">View service guests</button>}
    </div>
    {!data ? <p role="status" className="mt-3 text-sm text-muted-foreground">{loading ? "Loading…" : "Service QR is not counted separately yet. Until that is switched on, openings of service signs are included under Showroom QR. No Service QR numbers are shown here, rather than showing zeros that were never measured."}</p> : <>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><dt className="text-xs font-semibold text-muted-foreground">QR scans</dt><dd className="font-display text-2xl font-extrabold tabular-nums">{data.scans}</dd></div>
        <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2"><dt className="text-xs font-semibold text-muted-foreground">Guest visits</dt><dd className="font-display text-2xl font-extrabold tabular-nums">{data.visits}</dd></div>
      </dl>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Service QR by sign placement</caption>
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th scope="col" className="py-1.5 pr-2 font-semibold">Placement</th><th scope="col" className="px-2 py-1.5 text-right font-semibold">Scans</th><th scope="col" className="px-2 py-1.5 text-right font-semibold">Visits</th><th scope="col" className="px-2 py-1.5 text-right font-semibold">Chats</th><th scope="col" className="py-1.5 pl-2 text-right font-semibold">Sent</th></tr></thead>
          <tbody>{data.rows.map((r) => <tr key={r.placement} className="border-b border-border/60 last:border-0"><th scope="row" className="py-1.5 pr-2 text-left font-medium">{r.label}</th><td className="px-2 py-1.5 text-right tabular-nums">{r.scans}</td><td className="px-2 py-1.5 text-right tabular-nums">{r.visits}</td><td className="px-2 py-1.5 text-right tabular-nums">{r.chats}</td><td className="py-1.5 pl-2 text-right tabular-nums">{r.requests}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Counted apart from Showroom QR. A scan is one request to the printed code; a guest visit is one browser opening the page, so the same person can appear in both and the two are never added together. “Chats” are D.A.V.E. chats started from the sign; “Sent” is a chat the shopper chose to send to the team with consent. Appraisal requests and offers are not counted here yet. Placement comes from the sign’s saved design.</p>
    </>}
  </section>;
}
