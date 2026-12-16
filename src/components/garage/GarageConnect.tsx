import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GarageVerify } from "@/components/garage/GarageVerify";
import { useGarageCards, useVerifiedShopper } from "@/components/garage/Garage";
import { GARAGE_COPY, garageMoney, type GarageLang } from "@/lib/garage/garage";
import { EXPORT_CHALLENGE, EXPORT_COPY, EXPORT_STATE } from "@/lib/garage/export";
import { garageConnectApprove, garageConnectCancel, garageExportDestination } from "@/lib/garage/export.functions";

function useDestination() {
  const load = useServerFn(garageExportDestination);
  return useQuery({ queryKey: ["garage-export-destination"], queryFn: () => load(), staleTime: 300_000, retry: false });
}

/** My Garage entry point: opens HarborShield 360's own import page in a new tab with no shopper data. Hidden until the destination is configured. */
export function SendToHarborShield({ lang }: { lang: GarageLang }) {
  const dest = useDestination();
  const start = dest.data?.start;
  if (!start) return null;
  const T = EXPORT_COPY[lang];
  return <div className="mt-4 px-1">
    <Button asChild variant="outline" className="min-h-12 w-full rounded-xl text-base font-semibold"><a href={start} target="_blank" rel="noopener noreferrer"><ShieldCheck className="size-5 text-partner-teal" aria-hidden />{T.send}<ExternalLink className="size-4" aria-hidden /></a></Button>
    <p className="mt-1 text-xs text-muted-foreground">{T.sendHelp}</p>
  </div>;
}

/**
 * Consent screen for a HarborShield 360 import request. Nothing is ticked in advance, notes are off, and the shopper leaves this page
 * only to the address the server builds from its own configuration. The request's values are used as opaque text and never as a destination.
 */
export function GarageConnect({ state, challenge, lang, go = (url: string) => window.location.assign(url) }: { state: string | null; challenge: string | null; lang: GarageLang; go?: (url: string) => void }) {
  const T = EXPORT_COPY[lang], G = GARAGE_COPY[lang];
  const { verified, loading } = useVerifiedShopper();
  const dest = useDestination();
  const cards = useGarageCards(null);
  const approveFn = useServerFn(garageConnectApprove), cancelFn = useServerFn(garageConnectCancel);
  const [chosen, setChosen] = useState<string[]>([]), [notes, setNotes] = useState(false);
  const valid = !!state && !!challenge && EXPORT_STATE.test(state) && EXPORT_CHALLENGE.test(challenge);
  const approve = useMutation({ mutationFn: () => approveFn({ data: { state: state!, challenge: challenge!, items: chosen, includeNotes: notes } }), onSuccess: (r) => go(r.redirect) });
  const cancel = useMutation({ mutationFn: () => cancelFn({ data: { state: state ?? "" } }), onSuccess: (r) => go(r.redirect ?? "/my-garage"), onError: () => go("/my-garage") });
  const busy = approve.isPending || cancel.isPending || approve.isSuccess || cancel.isSuccess;
  const back = <Button asChild variant="outline" className="min-h-12 w-full"><a href="/my-garage">{T.back}</a></Button>;
  const cancelButton = <Button type="button" variant="outline" className="min-h-12 w-full" disabled={busy} onClick={() => cancel.mutate()}>{T.cancel}</Button>;

  if (loading || dest.isPending) return <p role="status" className="text-sm text-muted-foreground">{T.working}</p>;
  if (!dest.data?.host) return <div className="space-y-4"><p role="alert">{T.unavailable}</p>{back}</div>;
  if (!valid) return <div className="space-y-3"><p role="alert">{T.invalid}</p>
    {dest.data.start && <Button asChild className="min-h-12 w-full"><a href={dest.data.start} rel="noopener noreferrer">{T.restart}</a></Button>}{back}</div>;

  const list = cards.data ?? [];
  const all = list.length > 0 && chosen.length === list.length;
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return <div className="space-y-5">
    <p className="text-base">{T.intro(dest.data.host)}</p>
    {!verified ? <div className="space-y-4"><p className="font-semibold">{T.verify}</p><GarageVerify lang={lang} />{cancelButton}</div>
      : cards.isPending ? <p role="status" className="text-sm text-muted-foreground">{G.loading}</p>
      : cards.error ? <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{G.errLoad}</p><Button variant="outline" className="min-h-12 w-full" onClick={() => void cards.refetch()}>{G.retry}</Button>{cancelButton}</div>
      : list.length === 0 ? <div className="space-y-3"><p>{T.empty}</p>{cancelButton}</div>
      : <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (chosen.length && !busy) approve.mutate(); }}>
        <fieldset className="space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <legend className="font-display text-lg font-bold">{T.choose}</legend>
            <Button type="button" variant="ghost" className="min-h-11" onClick={() => setChosen(all ? [] : list.map((c) => c.id))}>{all ? T.clearAll : T.selectAll}</Button>
          </div>
          {list.map((c) => <label key={c.id} className="grid min-h-14 cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-border bg-card p-3">
            <input type="checkbox" className="size-5 accent-primary" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} />
            <span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span>
              <span className="block truncate text-sm text-muted-foreground">{[c.dealer, c.price != null ? garageMoney(c.price) : null, G.state[c.state], c.notes.trim() ? T.hasNote : null].filter(Boolean).join(" · ")}</span></span>
          </label>)}
        </fieldset>
        <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-secondary p-3">
          <input type="checkbox" className="mt-0.5 size-5 accent-primary" checked={notes} onChange={(e) => setNotes(e.target.checked)} />
          <span><span className="block font-semibold">{T.notes}</span><span className="block text-sm text-muted-foreground">{T.notesHelp}</span></span>
        </label>
        <div className="space-y-1 text-sm text-muted-foreground"><p>{T.shared}</p><p>{T.notShared}</p></div>
        {approve.isError && <p role="alert" className="text-sm text-destructive">{T.failed}</p>}
        {chosen.length === 0 && <p className="text-sm text-muted-foreground">{T.none}</p>}
        <div className="space-y-2">
          <Button type="submit" className="min-h-14 w-full rounded-xl text-base font-bold" disabled={chosen.length === 0 || busy}>{busy ? T.working : T.approve(chosen.length)}</Button>
          {cancelButton}
        </div>
      </form>}
  </div>;
}
