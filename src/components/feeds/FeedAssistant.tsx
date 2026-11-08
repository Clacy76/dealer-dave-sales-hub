import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { feedAssistant } from "@/lib/feeds/feeds.functions";
import type { ProviderId } from "@/lib/feeds/providers";

type Msg = { role: "user" | "assistant"; content: string };
export function FeedAssistant({ dealershipId, provider, headers, sample, error, onMapping }: {
  dealershipId: string; provider: ProviderId; headers?: string[] | undefined; sample?: string[][] | undefined; error?: string | undefined;
  onMapping?: ((m: Record<string, string>) => void) | undefined;
}) {
  const ask = useServerFn(feedAssistant);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  async function send(question: string) {
    if (!question.trim() || busy) return;
    setBusy(true); setQ("");
    const next: Msg[] = [...msgs, { role: "user", content: question }];
    setMsgs(next);
    try {
      const r = await ask({ data: { dealershipId, provider, question, ...(headers ? { headers } : {}), ...(sample ? { sample: sample.slice(0, 3) } : {}), ...(error ? { error } : {}), history: msgs.slice(-10) } });
      const text = r.reply + (r.warnings.length ? `\n\nWatch out:\n• ${r.warnings.join("\n• ")}` : "");
      setMsgs([...next, { role: "assistant", content: text }]);
      setMapping(r.mapping);
    } catch (e) {
      setMsgs([...next, { role: "assistant", content: e instanceof Error ? e.message : "Something went wrong." }]);
    } finally { setBusy(false); }
  }
  const starters = [headers ? "Map these columns for me" : "How do I get a feed from this provider?", error ? "Why did this fail and what do I do?" : "What should I ask my provider for?"];
  return (
    <section className="rounded-lg border bg-card p-4" aria-label="AI setup helper">
      <h3 className="flex items-center gap-2 font-semibold"><Bot className="size-4 text-primary" />AI setup helper</h3>
      <p className="mt-1 text-xs text-muted-foreground">Guidance only. It never sees your credentials and can't change anything without you.</p>
      <div className="mt-3 max-h-80 space-y-3 overflow-y-auto text-sm">
        {msgs.length === 0 && <div className="flex flex-wrap gap-2">{starters.map(s => <Button key={s} size="sm" variant="outline" onClick={() => send(s)}>{s}</Button>)}</div>}
        {msgs.map((m, i) => <div key={i} className={m.role === "user" ? "ml-8 rounded-md bg-muted p-2" : "mr-4 whitespace-pre-wrap"}>{m.content}</div>)}
        {busy && <p className="text-muted-foreground" role="status">Thinking…</p>}
      </div>
      {onMapping && Object.keys(mapping).length > 0 && <Button size="sm" className="mt-3" onClick={() => onMapping(mapping)}>Use suggested mapping ({Object.keys(mapping).length} fields)</Button>}
      <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void send(q); }}>
        <Textarea aria-label="Ask the setup helper" rows={2} value={q} onChange={e => setQ(e.target.value)} placeholder="Ask about your feed…" />
        <Button type="submit" size="icon" aria-label="Send" disabled={busy}><Send /></Button>
      </form>
    </section>
  );
}
