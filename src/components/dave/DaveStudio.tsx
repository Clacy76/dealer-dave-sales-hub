import {assistantDisplayName} from '@/lib/assistant-brand';
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Bot, ArrowDown, ArrowUp, BarChart3, History, MessageSquare, Mic, Route as RouteIcon, Send, Sparkles, UserRound, AlertTriangle, CheckCircle2, Lock, FlaskConical } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CollapsiblePanel, PanelPrefsProvider } from "@/components/dashboard/CollapsiblePanel";
import { studioOverview, saveDaveDraft, publishDaveVersion, previewVoice, startDaveSession, daveSessionView, daveTurn, setDaveLanguage } from "@/lib/dave/agent.functions";
import { LANGS, langOf, speechAvailable, type LangCode } from "@/lib/dave/languages";
import { REQUIRED, STAGE_LABEL, validateConfig, type AgentConfig, type StageKey } from "@/lib/dave/road";
import { cn } from "@/lib/utils";
import { QrCampaignSettings } from "./QrCampaignSettings";
import { WantedVehiclesEditor } from './WantedVehiclesEditor';

const sel = "h-9 rounded-md border bg-background px-2 text-sm";
const EXAMPLES: { title: string; lines: [string, string][] }[] = [
  { title: "QR scan → trade → test drive (synthetic)", lines: [["dave", "You're chatting with an AI assistant… I see you're looking at the 2024 Honda Accord. What brought you to it?"], ["customer", "Need something reliable for commuting"], ["dave", "Here's what our records show: 2024 Honda Accord, EX trim, 12,400 miles, VIN …"], ["customer", "I'd trade my 2017 Civic, about 64,000 miles"], ["dave", "Thanks — our team will look at it in person. Cash, finance or lease?"], ["customer", "Finance. Can I drive it Saturday?"], ["dave", "Times we're open: Saturday 9:00-18:00. A salesperson will confirm the exact time."]] },
  { title: "Customer declines trade, asks for a person (synthetic)", lines: [["customer", "No trade, just buying"], ["dave", "No problem. Are you leaning toward cash, financing or leasing?"], ["customer", "Can I talk to a real person?"], ["dave", "Absolutely — connecting you with a real person now, with everything we've discussed."]] },
  { title: "Spanish conversation (synthetic)", lines: [["customer", "Hola, me interesa esta camioneta"], ["dave", "Entendido. ¿Qué es lo más importante para usted — espacio, consumo de gasolina, equipamiento o presupuesto?"]] },
];

export function DaveStudio({ dealershipId }: { dealershipId: string }) {
  const fn = useServerFn(studioOverview);
  const q = useQuery({ queryKey: ["dave-studio", dealershipId], queryFn: () => fn({ data: { dealershipId } }) });
  const me = useQuery({ queryKey: ["me"], queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? "anon" });
  if (q.isLoading || !me.data) return <p role="status" className="text-sm text-muted-foreground">Loading D.A.I.V.E. Agent Studio…</p>;
  if (q.error) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  return <PanelPrefsProvider userId={me.data}><Studio d={q.data!} dealershipId={dealershipId} /></PanelPrefsProvider>;
}

function Studio({ d, dealershipId }: { d: any; dealershipId: string }) {
  const qc = useQueryClient(); const refresh = () => qc.invalidateQueries({ queryKey: ["dave-studio", dealershipId] });
  const save = useServerFn(saveDaveDraft); const publish = useServerFn(publishDaveVersion);
  const draft = d.versions.find((v: any) => v.state === "draft"); const live = d.versions.find((v: any) => v.state === "published");
  const [cfg, setCfg] = useState<AgentConfig>((draft ?? live)?.config ?? d.defaults);
  const errs = validateConfig(cfg);
  const set = (p: Partial<AgentConfig>) => setCfg({ ...cfg, ...p });
  const act = async (p: Promise<any>, ok: string) => { try { await p; toast.success(ok); refresh(); } catch (e) { toast.error((e as Error).message); } };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-kpi-amber/40 bg-kpi-amber/10 p-3 text-sm">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-kpi-amber" />
        <p><b>Vehicle QR destinations remain unchanged.</b> Dealership-wide QR campaigns have a separate consent-gated inventory chat; configure and test them below. This persona playground remains a staff test chat.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-sidebar p-3 text-sidebar-accent-foreground shadow-card sm:grid-cols-4">
        {[["Live version", live ? `v${live.version}` : "None", "text-kpi-teal"], ["Draft", draft ? `v${draft.version}` : "—", "text-kpi-blue"], ["Test chats", d.totalSessions, "text-kpi-purple"], ["Handoffs", d.handoffs, "text-kpi-green"]].map(([l, v, t]) => (
          <div key={l as string} className="rounded-xl border border-sidebar-border px-3 py-2"><p className={cn("font-display text-2xl font-bold", t as string)}>{v as any}</p><p className="text-[11px] text-sidebar-foreground">{l as string}</p></div>))}
      </div>

      <p className="text-base"><Link className="font-semibold text-primary underline" to="/d/$dealershipId/signage" params={{dealershipId}}>Open Dealership QR (Showroom D.A.I.V.E.)</Link> to print a store-wide QR that opens this assistant with no login or car selection.</p>
      <QrCampaignSettings dealer={dealershipId} manager={true}/>
      <CollapsiblePanel id="dave-persona" title="Persona & greeting" icon={<UserRound className="size-5" />} tone="blue" summary={`${assistantDisplayName(cfg.displayName)} · ${cfg.tone} · ${cfg.length} replies · ${(cfg.languages?.length ? cfg.languages : ["en", "es"]).length} languages${cfg.bilingual ? " · auto-detect" : ""}`}>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-medium">Display name<Input value={assistantDisplayName(cfg.displayName)} maxLength={40} onChange={(e) => set({ displayName: e.target.value })} /></label>
          <label className="text-xs font-medium">Greeting<Input value={cfg.greeting} maxLength={300} onChange={(e) => set({ greeting: e.target.value })} /></label>
          <label className="text-xs font-medium">Tone<select className={cn(sel, "w-full")} value={cfg.tone} onChange={(e) => set({ tone: e.target.value as any })}><option value="friendly">Friendly</option><option value="professional">Professional</option><option value="energetic">Energetic</option><option value="calm">Calm</option></select></label>
          <label className="text-xs font-medium">Reply length<select className={cn(sel, "w-full")} value={cfg.length} onChange={(e) => set({ length: e.target.value as any })}><option value="short">Short</option><option value="medium">Medium</option><option value="detailed">Detailed</option></select></label>
          <label className="text-xs font-medium">Inventory aging threshold (days)<Input aria-label="Inventory aging threshold" type="number" min={1} max={730} value={cfg.agingThresholdDays ?? 60} onChange={e=>set({agingThresholdDays:Number(e.target.value)})}/></label>
          <label className="text-xs font-medium">Default language<select className={cn(sel, "w-full")} value={cfg.language} onChange={(e) => { const l = e.target.value as LangCode; const en = cfg.languages?.length ? cfg.languages : (["en", "es"] as LangCode[]); set({ language: l, languages: en.includes(l) ? en : [...en, l] }); }}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.english}</option>)}</select></label>
          <div className="flex items-center gap-2 pt-5"><Switch id="bi" checked={cfg.bilingual} onCheckedChange={(v) => set({ bilingual: v })} /><Label htmlFor="bi">Auto-detect the customer's language and reply in it</Label></div>
          <LanguagesEditor cfg={cfg} set={set} />
          <label className="text-xs font-medium md:col-span-2">AI disclosure (shown first in every chat — required)<Textarea rows={2} value={cfg.disclosure} maxLength={300} onChange={(e) => set({ disclosure: e.target.value })} /></label>
        </div>
        <WantedVehiclesEditor value={cfg.wantedVehicles??[]} onChange={wantedVehicles=>set({wantedVehicles})}/>
      </CollapsiblePanel>

      <CollapsiblePanel id="dave-voice" title="Voice" icon={<Mic className="size-5" />} tone="violet" summary={d.voice.configured ? (cfg.voiceId ? "Voice selected" : "No voice selected") : "Not connected — text only"} defaultOpen={false}>
        <VoicePanel d={d} cfg={cfg} set={set} dealershipId={dealershipId} />
      </CollapsiblePanel>

      <CollapsiblePanel id="dave-road" title="Road to the sale" icon={<RouteIcon className="size-5" />} tone="teal" summary={cfg.stages.filter((s) => s.enabled).map((s) => STAGE_LABEL[s.key].split(" ")[0]).join(" → ")}>
        <Workflow cfg={cfg} set={set} followup={d.followupCadence} dealershipId={dealershipId} />
      </CollapsiblePanel>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 pb-16 shadow-lift sm:pb-3 sm:pr-48">
        {errs.length ? <p className="flex-1 text-xs text-destructive">{errs.join(" ")}</p> : <p className="flex-1 text-xs text-muted-foreground">Save changes as a draft, test them in the test chat, then publish.</p>}
        <Button variant="outline" disabled={!!errs.length} onClick={() => act(save({ data: { dealershipId, config: cfg } }), "Draft saved")}>Save draft</Button>
        <Button disabled={!!errs.length || !draft} onClick={() => act(publish({ data: { dealershipId, versionId: draft.id } }), `Draft v${draft.version} published`)}>Publish draft</Button>
      </div>

      <CollapsiblePanel id="dave-sim" title="Test chat" icon={<FlaskConical className="size-5" />} tone="green" summary="Chat with D.A.I.V.E. using real inventory. Handoffs create [TEST] leads.">
        <Simulator d={d} dealershipId={dealershipId} onDone={refresh} />
      </CollapsiblePanel>

      <CollapsiblePanel id="dave-funnel" title="Stage funnel" icon={<BarChart3 className="size-5" />} tone="amber" summary={`${d.totalSessions} chats · ${d.handoffs} handed off (test chats only so far)`} defaultOpen={false}>
        <Funnel d={d} />
      </CollapsiblePanel>

      <CollapsiblePanel id="dave-versions" title="Version history" icon={<History className="size-5" />} tone="blue" summary={`${d.versions.length} versions`} defaultOpen={false}>
        <ul className="divide-y text-sm">{d.versions.map((v: any) => (
          <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="w-10 font-display font-bold">v{v.version}</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", v.state === "published" ? "bg-kpi-green/15 text-kpi-green" : v.state === "draft" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>{v.state === "published" ? "Live" : v.state === "draft" ? "Draft" : "Archived"}</span>
            <span className="flex-1 text-xs text-muted-foreground">{assistantDisplayName(v.config.displayName)} · {new Date(v.created_at).toLocaleString()}{v.published_at ? ` · published ${new Date(v.published_at).toLocaleString()}` : ""}</span>
            <Button size="sm" variant="ghost" onClick={() => setCfg(v.config)}>Load into editor</Button>
            {v.state === "archived" && <Button size="sm" variant="outline" onClick={() => act(publish({ data: { dealershipId, versionId: v.id } }), `Rolled back to v${v.version}`)}>Roll back to this</Button>}
          </li>))}{!d.versions.length && <li className="py-2 text-muted-foreground">No versions yet — save a draft.</li>}</ul>
      </CollapsiblePanel>

      <CollapsiblePanel id="dave-examples" title="Example conversations" icon={<MessageSquare className="size-5" />} tone="violet" summary="Synthetic samples — not real customers" defaultOpen={false}>
        <div className="grid gap-3 lg:grid-cols-3">{EXAMPLES.map((ex) => (
          <div key={ex.title} className="space-y-1.5 rounded-xl border p-3"><p className="text-xs font-bold">{ex.title}</p>
            {ex.lines.map(([r, t], i) => <p key={i} className={cn("rounded-lg px-2 py-1 text-xs", r === "dave" ? "bg-primary/10" : "ml-6 bg-muted")}>{t}</p>)}</div>))}</div>
      </CollapsiblePanel>
    </div>
  );
}

function VoicePanel({ d, cfg, set, dealershipId }: any) {
  const prev = useServerFn(previewVoice); const [busy, setBusy] = useState(false);
  if (!d.voice.configured) return (
    <div className="space-y-2 text-sm"><p className="flex items-center gap-2 font-semibold"><Lock className="size-4" />No voice service connected</p>
      <p className="text-muted-foreground">D.A.I.V.E. is text only. To add speech, connect ElevenLabs (add the ELEVENLABS_API_KEY secret). Approved voices and a preview button will appear here then. Nothing plays until it's connected.</p>
      <Button size="sm" variant="outline" disabled>Preview voice (not connected)</Button><SpeechTable connected={false} /></div>);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Voice" className={sel} value={cfg.voiceId ?? ""} onChange={(e) => set({ voiceId: e.target.value || null })}><option value="">No voice</option>{d.voice.voices.map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
      <Button size="sm" variant="outline" disabled={!cfg.voiceId || busy} onClick={async () => { setBusy(true); try { const r = await prev({ data: { dealershipId, voiceId: cfg.voiceId, text: `${cfg.greeting} I'm ${cfg.displayName}.` } }); new Audio(`data:audio/mpeg;base64,${r.audio}`).play(); } catch (e) { toast.error((e as Error).message); } setBusy(false); }}>Preview voice</Button>
    </div>);
}

function Workflow({ cfg, set, followup, dealershipId }: { cfg: AgentConfig; set: (p: Partial<AgentConfig>) => void; followup: any; dealershipId: string }) {
  const [open, setOpen] = useState<StageKey | null>(null);
  const move = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 1 || j > cfg.stages.length - 2) return; const s = [...cfg.stages]; [s[i], s[j]] = [s[j]!, s[i]!]; set({ stages: s }); };
  const upd = (k: StageKey, p: any) => set({ stages: cfg.stages.map((s) => (s.key === k ? { ...s, ...p } : s)) });
  return (
    <div className="space-y-3">
      <ol className="space-y-2">{cfg.stages.map((s, i) => {
        const req = REQUIRED.includes(s.key); const pinned = i === 0 || i === cfg.stages.length - 1;
        return (
          <li key={s.key} className={cn("rounded-xl border bg-card", !s.enabled && "opacity-60")}>
            <div className="flex items-center gap-2 p-2.5">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", s.enabled ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{i + 1}</span>
              <button className="flex-1 text-left text-sm font-semibold" onClick={() => setOpen(open === s.key ? null : s.key)} aria-expanded={open === s.key}>{STAGE_LABEL[s.key]}{req && <span className="ml-2 text-[10px] font-bold uppercase text-muted-foreground">Required</span>}</button>
              {!pinned && <><Button size="icon" variant="ghost" aria-label={`Move ${STAGE_LABEL[s.key]} up`} disabled={i <= 1} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={`Move ${STAGE_LABEL[s.key]} down`} disabled={i >= cfg.stages.length - 2} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button></>}
              <Switch aria-label={`${STAGE_LABEL[s.key]} on`} checked={s.enabled} disabled={req} onCheckedChange={(v) => upd(s.key, { enabled: v })} />
            </div>
            {open === s.key && <div className="grid gap-2 border-t p-3 md:grid-cols-2">
              <label className="text-xs font-medium">English wording<Textarea rows={3} value={s.template} onChange={(e) => upd(s.key, { template: e.target.value })} /></label>
              <label className="text-xs font-medium">Spanish wording<Textarea rows={3} value={s.templateEs ?? ""} onChange={(e) => upd(s.key, { templateEs: e.target.value })} /></label>
              <p className="text-[11px] text-muted-foreground md:col-span-2">Fields: {"{name} {dealer} {vehicle} {greeting}"}{s.key === "vehicle" ? " {facts} (real inventory record only)" : ""}{s.key === "test_drive" ? " {slots} (business hours; never a booking)" : ""}. AI may only reword — it can't add numbers, prices, rates or approvals.</p>
            </div>}
          </li>);
      })}</ol>
      <div className="rounded-xl border border-dashed p-3 text-sm">
        <p className="font-semibold">After handoff: follow-up</p>
        <p className="text-muted-foreground">Customers who said yes to contact join the “New D.A.I.V.E. QR lead” cadence {followup?.active ? <span className="font-semibold text-kpi-green">(on)</span> : <span className="font-semibold text-kpi-amber">(off — nobody is enrolled)</span>}. <Link className="text-primary underline" to="/d/$dealershipId/follow-up" params={{ dealershipId }}>Edit cadence</Link></p>
      </div>
      <p className="text-xs text-muted-foreground">D.A.I.V.E. skips any step already answered or declined, jumps ahead when the customer asks for a test drive, and hands off immediately if they ask for a person.</p>
    </div>
  );
}

function SpeechTable({ connected }: { connected: boolean }) {
  return (<div className="mt-2 rounded-lg border p-2 text-xs"><p className="mb-1 font-semibold">Speech by language</p>
    <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">{LANGS.map((l) => <li key={l.code}>{l.english}: <b>{speechAvailable(l.code, connected) ? "voice available" : "text only"}</b></li>)}</ul>
    <p className="mt-1 text-muted-foreground">{connected ? "Urdu, Punjabi and Cantonese aren't on the voice provider's supported list, so they stay text only." : "No speech service is connected, so every language is text only. After connecting, Urdu, Punjabi and Cantonese would still be text only on the current provider."}</p></div>);
}

function LanguagesEditor({ cfg, set }: { cfg: AgentConfig; set: (p: Partial<AgentConfig>) => void }) {
  const on = cfg.languages?.length ? cfg.languages : (["en", "es"] as LangCode[]);
  const toggle = (c: LangCode, v: boolean) => { if (c === cfg.language && !v) return; set({ languages: v ? [...on, c] : on.filter((x) => x !== c) }); };
  return (
    <fieldset className="space-y-2 md:col-span-2">
      <legend className="text-xs font-medium">Languages customers can use</legend>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">{LANGS.map((l) => (
        <label key={l.code} className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs"><input type="checkbox" checked={on.includes(l.code)} disabled={l.code === cfg.language} onChange={(e) => toggle(l.code, e.target.checked)} />
          <span><span lang={l.code} dir={l.dir}>{l.native}</span> <span className="text-muted-foreground">· {l.english}</span>{!l.reviewedTemplates && <span className="block text-[10px] text-kpi-amber">AI-translated replies</span>}</span></label>))}</div>
      <p className="text-[11px] text-muted-foreground">English and Spanish use your reviewed wording. Other languages are translated by AI from the English wording and checked so prices, VIN, stock numbers and names stay exact; if a check fails D.A.I.V.E. replies in English. "Pakistani" isn't a language — use Urdu or Punjabi.</p>
      <details className="rounded-lg border p-2"><summary className="cursor-pointer text-xs font-medium">Greeting per language (optional)</summary>
        <div className="mt-2 grid gap-2 md:grid-cols-2">{on.filter((c) => c !== "en").map((c) => { const l = langOf(c); return (
          <label key={c} className="text-xs">{l.english}<Input lang={c} dir={l.dir} value={cfg.greetings?.[c] ?? ""} maxLength={300} placeholder={c === "es" ? "¡Hola! Gracias por visitarnos." : "Leave blank to translate the main greeting"} onChange={(e) => set({ greetings: { ...cfg.greetings, [c]: e.target.value } })} /></label>); })}</div>
        <p className="mt-1 text-[11px] text-muted-foreground">Have a fluent speaker review custom greetings.</p></details>
    </fieldset>
  );
}

function Simulator({ d, dealershipId, onDone }: { d: any; dealershipId: string; onDone: () => void }) {
  const start = useServerFn(startDaveSession); const view = useServerFn(daveSessionView); const turn = useServerFn(daveTurn); const setLang = useServerFn(setDaveLanguage);
  const [lang, setLangPick] = useState<LangCode | "">("");
  const [vehicleId, setVehicleId] = useState(""); const [useDraft, setUseDraft] = useState(true);
  const [sid, setSid] = useState<string | null>(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [last, setLast] = useState<any>(null);
  const s = useQuery({ queryKey: ["dave-session", sid], queryFn: () => view({ data: { sessionId: sid! } }), enabled: !!sid });
  const end = useRef<HTMLDivElement>(null); useEffect(() => end.current?.scrollIntoView({ block: "nearest" }), [s.data]);
  const draft = d.versions.find((v: any) => v.state === "draft"); const live = d.versions.find((v: any) => v.state === "published");
  const versionId = (useDraft ? draft ?? live : live)?.id ?? null;
  const title = (v: any) => [v.year, v.make, v.model, v.trim_level].filter(Boolean).join(" ") + (v.stock_number ? ` · #${v.stock_number}` : "");
  const send = async (e: React.FormEvent) => { e.preventDefault(); if (!msg.trim() || !sid) return; setBusy(true);
    try { const r = await turn({ data: { sessionId: sid, message: msg.trim(), createTestLead: true } }); setLast(r); setMsg(""); await s.refetch(); if (r.handoff) { toast.success(r.handoff.customerId ? "Handed off — [TEST] lead created with full transcript" : "Handoff simulated"); onDone(); } } catch (er) { toast.error((er as Error).message); } setBusy(false); };
  const sess = s.data?.session;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Vehicle (simulated QR scan)" className={cn(sel, "min-w-56 flex-1")} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}><option value="">Simulated QR scan: choose a vehicle…</option>{d.vehicles.map((v: any) => <option key={v.id} value={v.id}>{title(v)}</option>)}</select>
        <select aria-label="Start language" className={sel} value={lang} onChange={(e) => setLangPick(e.target.value as LangCode | "")}><option value="">Start in default language</option>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.native} · {l.english}</option>)}</select>
        <div className="flex items-center gap-2"><Switch id="usedraft" checked={useDraft} onCheckedChange={setUseDraft} /><Label htmlFor="usedraft" className="text-xs">Use draft</Label></div>
        <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); try { const r = await start({ data: { dealershipId, vehicleId: vehicleId || null, versionId, ...(lang ? { language: lang } : {}) } }); setSid(r.sessionId); setLast(null); } catch (e) { toast.error((e as Error).message); } setBusy(false); }}><Sparkles className="size-4" />Start test chat</Button>
      </div>
      {!versionId && <p className="text-xs text-muted-foreground">No saved version yet — the test uses default settings.</p>}
      {sid && sess && <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
        <div className="flex min-h-80 flex-col rounded-xl border">
          <div className="flex-1 space-y-2 overflow-y-auto p-3" style={{ maxHeight: 420 }}>
            {s.data!.messages.map((m: any) => <div key={m.id} lang={m.language ?? undefined} dir="auto" className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm", m.role === "dave" ? "bg-primary/10" : "ml-auto bg-sidebar text-sidebar-accent-foreground")}>{m.role === "dave" && <Bot className="mb-0.5 inline size-3.5 text-primary" />} <bdi>{m.body}</bdi>{m.ai_translated && <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground" dir="ltr">AI-translated</span>}</div>)}
            <div ref={end} />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t px-2 pt-2 text-xs">
            <label className="flex items-center gap-1">Customer's language
              <select aria-label="Customer's language" className={sel} value={sess.language} disabled={!!sess.handed_off_at || busy} onChange={async (e) => { try { await setLang({ data: { sessionId: sid!, language: e.target.value as LangCode } }); await s.refetch(); } catch (er) { toast.error((er as Error).message); } }}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.native} · {l.english}</option>)}</select></label>
            <span className="text-muted-foreground">{sess.language_source === "customer" ? "Chosen by customer" : sess.language_source === "auto" ? "Detected from messages" : "Dealer default"}</span>
            {last?.fellBackToEnglish && <span className="text-kpi-amber">Translation check failed — D.A.I.V.E. replied in English.</span>}
          </div>
          <form onSubmit={send} className="flex gap-2 p-2">
            <Input aria-label="Customer message" dir="auto" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={sess.handed_off_at ? "Handed off — start a new test" : "Type as the customer…"} disabled={!!sess.handed_off_at || busy} />
            <Button type="submit" size="sm" disabled={!!sess.handed_off_at || busy}><Send className="size-4" /></Button>
          </form>
        </div>
        <aside className="space-y-3 text-xs">
          <div className="rounded-xl border p-3"><p className="mb-2 font-bold uppercase tracking-wide text-muted-foreground">Stage</p>
            <ol className="space-y-1">{Object.keys(STAGE_LABEL).map((k) => { const done = sess.stage_completed?.[k]; const dec = sess.declined?.includes(k); return (
              <li key={k} className={cn("flex items-center gap-1.5", sess.stage === k && "font-bold text-primary")}>{done ? <CheckCircle2 className="size-3.5 text-kpi-green" /> : <span className="size-3.5 rounded-full border" />}{STAGE_LABEL[k as StageKey]}{dec && <span className="text-muted-foreground">· declined</span>}</li>); })}</ol>
            {last?.reason && <p className="mt-2 text-muted-foreground">Why: {last.reason}</p>}</div>
          <div className="rounded-xl border p-3"><p className="mb-1 font-bold uppercase tracking-wide text-muted-foreground">Facts the customer gave</p>
            <pre className="whitespace-pre-wrap break-words font-sans">{Object.keys(sess.facts ?? {}).length ? JSON.stringify(sess.facts, null, 1).replace(/[{}"]/g, "").trim() : "None yet"}</pre></div>
          <div className="rounded-xl border-l-4 border-primary bg-primary/5 p-3"><p className="font-bold">Next suggested action</p><p>{sess.next_action}</p></div>
          {sess.conversation_id && <Link className="block text-primary underline" to="/d/$dealershipId/conversations" params={{ dealershipId }}>Open the [TEST] conversation →</Link>}
        </aside>
      </div>}
    </div>
  );
}

function Funnel({ d }: { d: any }) {
  const keys = Object.keys(STAGE_LABEL) as StageKey[]; const max = Math.max(1, d.totalSessions);
  if (!d.totalSessions) return <p className="text-sm text-muted-foreground">No chats yet.</p>;
  return <div className="space-y-1.5">{keys.map((k) => { const n = d.funnel[k] ?? 0; return (
    <div key={k} className="flex items-center gap-2 text-xs"><span className="w-48 shrink-0">{STAGE_LABEL[k]}</span><div className="h-4 flex-1 overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${(n / max) * 100}%` }} /></div><span className="w-8 text-right font-semibold">{n}</span></div>); })}
    <p className="pt-1 text-[11px] text-muted-foreground">Counts test chats until customers are switched to this D.A.I.V.E.</p></div>;
}
