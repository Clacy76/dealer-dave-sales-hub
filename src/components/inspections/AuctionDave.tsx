import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { askAuctionDave } from '@/lib/inspections/auction-dave.functions';

const QUICK = ['What am I missing before I bid?', 'Explain my max bid', 'What should I ask the seller?'];

/** Ask Dave about the saved auction evaluation. Saves first, then the server re-reads the saved row under dealership access. */
export function AuctionDave({ inspectionId, saveFirst }: { inspectionId: string; saveFirst: () => Promise<void> }) {
  const ask = useServerFn(askAuctionDave);
  const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [log, setLog] = useState<{ q: string; a: string; fallback: boolean }[]>([]), [err, setErr] = useState('');
  async function send(text: string) {
    const question = text.trim(); if (!question || busy) return;
    setBusy(true); setErr('');
    try { await saveFirst(); const r = await ask({ data: { inspectionId, question } }); setLog(l => [...l, { q: question, a: r.reply, fallback: r.fallback }].slice(-6)); setQ(''); }
    catch { setErr('D.A.I.V.E. could not answer right now. Your evaluation is unchanged.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="Ask D.A.I.V.E. about this auction vehicle" className="space-y-2 rounded-md border border-primary/40 bg-card p-3">
    <h4 className="font-semibold">Ask D.A.I.V.E. — auction partner</h4>
    <p className="text-xs text-muted-foreground">Uses only this saved evaluation: VIN details, photo findings, notes and your worksheet. No market values, comps or history reports are available to D.A.I.V.E.</p>
    <div className="flex flex-wrap gap-2">{QUICK.map(t => <Button key={t} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void send(t)}>{t}</Button>)}</div>
    {log.map((m, i) => <div key={i} className="space-y-1 text-sm"><p className="font-medium">You: {m.q}</p><p className="whitespace-pre-wrap rounded-md bg-muted p-2">{m.a}</p>{m.fallback && <p className="text-xs text-muted-foreground">Basic answer (AI unavailable).</p>}</div>)}
    {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void send(q); }}>
      <Input className="h-11" value={q} maxLength={1000} placeholder="Ask about this car…" onChange={e => setQ(e.target.value)} aria-label="Question for D.A.I.V.E." />
      <Button type="submit" className="h-11" disabled={busy || !q.trim()} aria-label="Send">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
    </form>
  </section>;
}
