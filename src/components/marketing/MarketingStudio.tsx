import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Sparkles, Send, Copy, Download, FileText, CheckCircle2, CalendarDays, Globe, BarChart3, ShieldAlert, History, Bot, Image as ImageIcon, Plug, Megaphone, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CollapsiblePanel, TONE, type Tone } from "@/components/dashboard/CollapsiblePanel";
import { CHANNELS, CHANNEL_IDS, STATUS_LABEL, allowedActions, type Channel, type PostStatus } from "@/lib/marketing/channels";
import { marketingChat, saveMarketingDraft, transitionMarketingPost, checkMarketingCopy, type Proposal } from "@/lib/marketing/marketing.functions";
import { isOfferPost, postText, promoActive } from "@/lib/marketing/guard";
import { vehicleTitle, money, signedPhotoUrls } from "@/lib/inventory/queries";
import { cn } from "@/lib/utils";

const CH_TONE: Record<Channel, Tone> = { facebook: "blue", instagram: "violet", tiktok: "red", blog: "teal", google_business: "green", x: "amber", linkedin: "blue", youtube: "red" };
const ST_TONE: Record<PostStatus, Tone> = { draft: "blue", submitted: "amber", approved: "green", rejected: "red", scheduled: "teal", published: "green", failed: "red" };
type Flag = { code: string; message: string; block: boolean };
type Post = { id: string; author_id: string; scope: "personal" | "official"; channel: Channel; status: PostStatus; title: string; body: string; hashtags: string[]; media_concept: string; vehicle_ids: string[]; photo_ids: string[]; promotion_id: string | null; ai_generated: boolean; guard_flags: Flag[]; version: number; scheduled_for: string | null; rejection_reason: string | null; published_url: string | null; published_at: string | null; failure_reason: string | null; updated_at: string; created_at: string };

export const postsKey = (d: string) => ["marketing-posts", d];
function usePosts(d: string) {
  return useQuery({ queryKey: postsKey(d), queryFn: async () => {
    const { data, error } = await supabase.from("marketing_posts").select("*").eq("dealership_id", d).order("updated_at", { ascending: false }).limit(300);
    if (error) throw error; return data as unknown as Post[];
  } });
}
export function useMarketingSettings(d: string) {
  return useQuery({ queryKey: ["marketing-settings", d], queryFn: async () => (await supabase.from("marketing_settings").select("*").eq("dealership_id", d).maybeSingle()).data });
}
/** Approved promotions of this dealership that are inside their dates today — the only offers a post may use. */
function useActivePromos(d: string) {
  return useQuery({ queryKey: ["mkt-promos", d], queryFn: async () => {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await supabase.from("marketing_promotions").select("id, title, starts_on, ends_on").eq("dealership_id", d).eq("approved", true).order("title");
    return (data ?? []).filter((p) => promoActive(p, today));
  } });
}
function ChannelChip({ ch }: { ch: Channel }) { return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", TONE[CH_TONE[ch]].chip)}>{CHANNELS[ch].label}</span>; }
function StatusChip({ s }: { s: PostStatus }) { return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", TONE[ST_TONE[s]].chip)}>{STATUS_LABEL[s]}</span>; }
function AiTag() { return <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground"><Bot className="size-3" />AI-generated · internal</span>; }
function Flags({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null;
  return <ul className="space-y-1">{flags.map((f, i) => <li key={i} className={cn("flex gap-1.5 rounded-md px-2 py-1 text-xs", f.block ? "bg-destructive/10 text-destructive" : "bg-kpi-amber/15 text-foreground")}><ShieldAlert className="mt-0.5 size-3.5 shrink-0" />{f.message}</li>)}</ul>;
}
const fullText = (p: { title: string; body: string; hashtags: string[] }) => [p.title, p.body, p.hashtags.join(" ")].filter(Boolean).join("\n\n");

/** In-page chat with the marketing agent. Proposals are never saved until the salesperson clicks Save. */
export function MarketingChat({ dealershipId, compact = false }: { dealershipId: string; compact?: boolean }) {
  const qc = useQueryClient();
  const chat = useServerFn(marketingChat); const save = useServerFn(saveMarketingDraft);
  const settings = useMarketingSettings(dealershipId);
  const allowed = (settings.data?.allowed_channels as Channel[] | undefined) ?? CHANNEL_IDS.slice(0, 6);
  const [channels, setChannels] = useState<Channel[]>(["facebook", "instagram"]);
  const [vehicleIds, setVehicleIds] = useState<string[]>([]);
  const [promotionId, setPromotionId] = useState<string>("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [vq, setVq] = useState("");
  const vehicles = useQuery({ queryKey: ["mkt-vehicles", dealershipId], queryFn: async () => (await supabase.from("vehicles").select("id, year, make, model, trim_level, price, stock_number, status").eq("dealership_id", dealershipId).eq("status", "available").order("updated_at", { ascending: false }).limit(200)).data ?? [] });
  const promos = useActivePromos(dealershipId);
  const history = useQuery({ queryKey: ["mkt-chat", dealershipId], queryFn: async () => (await supabase.from("marketing_chat_messages").select("id, role, body, proposals, created_at").order("created_at", { ascending: false }).eq("dealership_id", dealershipId).limit(compact ? 4 : 20)).data?.reverse() ?? [] });
  const filtered = (vehicles.data ?? []).filter((v) => !vq || `${vehicleTitle(v)} ${v.stock_number ?? ""}`.toLowerCase().includes(vq.toLowerCase())).slice(0, compact ? 5 : 12);

  const send = async (text = msg) => {
    if (!text.trim()) return; setBusy(true);
    try { await chat({ data: { dealershipId, message: text.trim(), vehicleIds, channels: channels.filter((c) => allowed.includes(c)), promotionId: promotionId || null } }); setMsg(""); await qc.invalidateQueries({ queryKey: ["mkt-chat", dealershipId] }); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const saveProposal = async (p: Proposal) => {
    try { const { flags: _f, ...draft } = p; const r = await save({ data: { dealershipId, postId: null, scope: "personal", aiGenerated: true, draft } }); toast.success(r.flags.some((f) => f.block) ? "Saved as draft — fix the flagged items before submitting" : "Saved to Drafts"); qc.invalidateQueries({ queryKey: postsKey(dealershipId) }); }
    catch (e) { toast.error((e as Error).message); }
  };
  const starters = ["Write a spotlight post for the selected vehicle", "Plan 3 posts for this week", "Draft an SEO blog post about this vehicle", "Give me a TikTok walkaround shot list"];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Channels">
        {allowed.map((ch) => { const on = channels.includes(ch); return (
          <button key={ch} type="button" aria-pressed={on} onClick={() => setChannels((c) => on ? c.filter((x) => x !== ch) : [...c, ch])}
            className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors", on ? cn(TONE[CH_TONE[ch]].chip, "border-transparent") : "text-muted-foreground hover:bg-muted")}>{CHANNELS[ch].label}</button>); })}
      </div>
      <div className="rounded-xl border bg-muted/30 p-2">
        <Input value={vq} onChange={(e) => setVq(e.target.value)} placeholder="Find an in-stock vehicle (year, model, stock #)" aria-label="Search vehicles" className="h-8 text-xs" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {filtered.map((v) => { const on = vehicleIds.includes(v.id); return (
            <button key={v.id} type="button" aria-pressed={on} disabled={!on && vehicleIds.length >= 3} onClick={() => setVehicleIds((s) => on ? s.filter((x) => x !== v.id) : [...s, v.id])}
              className={cn("rounded-lg border px-2 py-1 text-left text-xs disabled:opacity-40", on ? "border-primary bg-primary/10 font-semibold" : "bg-card hover:bg-muted")}>
              {vehicleTitle(v)}{v.price != null && <span className="ml-1 text-muted-foreground">{money(v.price)}</span>}</button>); })}
          {!filtered.length && <span className="text-xs text-muted-foreground">No available vehicles match.</span>}
        </div>
        {!!promos.data?.length && (
          <select value={promotionId} onChange={(e) => setPromotionId(e.target.value)} aria-label="Approved promotion" className="mt-2 h-8 w-full rounded-md border bg-background px-2 text-xs">
            <option value="">No promotion</option>{promos.data.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
      </div>
      <div className={cn("space-y-2 overflow-y-auto pr-1", compact ? "max-h-72" : "max-h-[560px]")} aria-live="polite">
        {!history.data?.length && <p className="text-xs text-muted-foreground">Pick vehicles and channels, then ask for content. The agent only uses your inventory, approved photos, your profile and approved promotions.</p>}
        {history.data?.map((m) => (
          <div key={m.id} className={cn("rounded-xl px-3 py-2 text-sm", m.role === "user" ? "ml-8 bg-primary text-primary-foreground" : "mr-4 border bg-card")}>
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.role === "agent" && (m.proposals as unknown as Proposal[]).map((p, i) => (
              <div key={i} className="mt-2 space-y-1.5 rounded-lg border bg-background p-2.5">
                <div className="flex flex-wrap items-center gap-1.5"><ChannelChip ch={p.channel} /><AiTag />{p.photo_ids.length > 0 && <span className="flex items-center gap-1 text-[11px] text-muted-foreground"><ImageIcon className="size-3" />{p.photo_ids.length} real photo{p.photo_ids.length > 1 ? "s" : ""}</span>}</div>
                {p.title && <p className="font-semibold">{p.title}</p>}
                <p className="line-clamp-6 whitespace-pre-wrap text-xs">{p.body}</p>
                {!!p.hashtags.length && <p className="text-xs text-primary">{p.hashtags.join(" ")}</p>}
                {p.media_concept && <p className="text-xs text-muted-foreground"><b>Media concept:</b> {p.media_concept}</p>}
                <Flags flags={p.flags} />
                <div className="flex gap-1.5"><Button size="sm" onClick={() => saveProposal(p)}>Save as draft</Button>{isOfferPost(postText(p), p.promotion_id)
                  ? <span className="self-center text-[11px] text-muted-foreground">Offer copy needs manager approval — save it as a draft and submit it.</span>
                  : <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(fullText(p)); toast.success("Copied"); }}><Copy className="size-3.5" /></Button>}</div>
              </div>
            ))}
          </div>
        ))}
        {busy && <p role="status" className="text-xs text-muted-foreground">Drafting…</p>}
      </div>
      <div className="flex flex-wrap gap-1.5">{starters.slice(0, compact ? 2 : 4).map((s) => <button key={s} type="button" onClick={() => send(s)} disabled={busy} className="rounded-full bg-muted px-2.5 py-1 text-[11px] hover:bg-muted/70">{s}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2">
        <Textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ask for captions, hashtags, a blog draft or a video concept…" aria-label="Message the marketing agent" rows={2} className="min-h-0 text-sm"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <Button type="submit" disabled={busy || !msg.trim()} aria-label="Send"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}

function PostRow({ p, onOpen, photo }: { p: Post; onOpen: () => void; photo?: string | undefined }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-left transition-shadow hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">{photo ? <img src={photo} alt="" className="size-full object-cover" /> : <FileText className="size-5 text-muted-foreground" />}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5"><ChannelChip ch={p.channel} /><StatusChip s={p.status} />{p.scope === "official" && <Badge variant="outline" className="text-[10px]">Dealership official</Badge>}{p.ai_generated && <AiTag />}{p.guard_flags.some((f) => f.block) && <span className="text-[11px] font-semibold text-destructive">Needs fixes</span>}</span>
          <span className="mt-0.5 block truncate text-sm font-semibold">{p.title || p.body.slice(0, 70)}</span>
          <span className="block text-[11px] text-muted-foreground">v{p.version} · {p.scheduled_for && p.status === "scheduled" ? `Scheduled ${new Date(p.scheduled_for).toLocaleString()}` : `Updated ${new Date(p.updated_at).toLocaleDateString()}`}</span>
        </span>
      </button>
    </li>
  );
}

/** Drafts / Approval queue / Calendar / Published / Analytics, each a collapsible card. */
export function MarketingBoards({ dealershipId, me, manager }: { dealershipId: string; me: string; manager: boolean }) {
  const posts = usePosts(dealershipId);
  const settings = useMarketingSettings(dealershipId);
  const [open, setOpen] = useState<string | null>(null);
  const all = posts.data ?? [];
  const photoIds = [...new Set(all.flatMap((p) => p.photo_ids.slice(0, 1)))];
  const photos = useQuery({ queryKey: ["mkt-thumbs", photoIds.join(",")], enabled: photoIds.length > 0, queryFn: async () => {
    const { data } = await supabase.from("vehicle_photos").select("id, storage_path").in("id", photoIds);
    const urls = await signedPhotoUrls((data ?? []).map((x) => x.storage_path));
    return Object.fromEntries((data ?? []).map((x) => [x.id, urls[x.storage_path]]));
  } });
  const thumb = (p: Post) => p.photo_ids[0] ? photos.data?.[p.photo_ids[0]] : undefined;
  const mine = all.filter((p) => p.author_id === me);
  const drafts = mine.filter((p) => p.status === "draft" || p.status === "rejected");
  const queue = all.filter((p) => p.status === "submitted" && (manager || p.author_id === me));
  const upcoming = all.filter((p) => (p.status === "scheduled" || p.status === "approved") && (manager || p.author_id === me)).sort((a, b) => (a.scheduled_for ?? "9").localeCompare(b.scheduled_for ?? "9"));
  const published = all.filter((p) => p.status === "published" || p.status === "failed");
  const current = all.find((p) => p.id === open) ?? null;
  const byChannel = CHANNEL_IDS.map((ch) => ({ ch, n: all.filter((p) => p.channel === ch && p.status === "published").length })).filter((x) => x.n);
  const counts = (["draft", "submitted", "approved", "rejected", "scheduled", "published", "failed"] as PostStatus[]).map((s) => ({ s, n: all.filter((p) => p.status === s).length }));
  const days = useMemo(() => { const m = new Map<string, Post[]>(); for (const p of upcoming) { const k = p.scheduled_for ? new Date(p.scheduled_for).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "Approved · not scheduled"; m.set(k, [...(m.get(k) ?? []), p]); } return [...m]; }, [upcoming]);
  if (posts.isLoading) return <p role="status" className="text-sm text-muted-foreground">Loading content…</p>;
  const list = (rows: Post[], empty: string) => rows.length ? <ul className="space-y-2">{rows.map((p) => <PostRow key={p.id} p={p} photo={thumb(p)} onOpen={() => setOpen(p.id)} />)}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>;

  return (
    <div className="space-y-5">
      <CollapsiblePanel id="mkt-drafts" title="My drafts" icon={<FileText className="size-4" />} tone="blue" summary={`${drafts.length} draft${drafts.length === 1 ? "" : "s"}${drafts.some((p) => p.status === "rejected") ? " · changes requested" : ""}`}>
        {list(drafts, "No drafts yet. Ask the agent for content and save what you like.")}
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-queue" title={manager ? "Approval queue" : "Waiting for approval"} icon={<CheckCircle2 className="size-4" />} tone="amber" summary={`${queue.length} awaiting review${manager ? "" : " (yours)"}`}>
        {list(queue, manager ? "Nothing waiting for review." : "Nothing submitted.")}
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-calendar" title="Content calendar" icon={<CalendarDays className="size-4" />} tone="teal" summary={`${upcoming.filter((p) => p.status === "scheduled").length} scheduled · ${upcoming.filter((p) => p.status === "approved").length} approved, not scheduled`}>
        <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground"><Plug className="size-3.5" />No social account is connected, so nothing posts automatically. At the scheduled time, copy the post, publish it yourself, then mark it published with the live link.</p>
        {days.length ? <div className="space-y-3">{days.map(([day, rows]) => <div key={day}><p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{day}</p><ul className="space-y-2">{rows.map((p) => <PostRow key={p.id} p={p} photo={thumb(p)} onOpen={() => setOpen(p.id)} />)}</ul></div>)}</div> : <p className="text-sm text-muted-foreground">Nothing approved or scheduled.</p>}
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-published" title="Published" icon={<Globe className="size-4" />} tone="green" defaultOpen={false} summary={`${published.filter((p) => p.status === "published").length} confirmed with a live link · ${published.filter((p) => p.status === "failed").length} failed`}>
        {list(published, "Nothing published yet. Posts show here only after someone confirms the live link.")}
      </CollapsiblePanel>
      <CollapsiblePanel id="mkt-analytics" title="Analytics" icon={<BarChart3 className="size-4" />} tone="violet" defaultOpen={false} summary="Content pipeline from real records · engagement not connected">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{counts.map(({ s, n }) => <div key={s} className="rounded-xl border bg-card p-3"><p className="font-display text-2xl font-bold">{n}</p><p className="text-[11px] text-muted-foreground">{STATUS_LABEL[s]}</p></div>)}</div>
        <p className="mt-3 text-xs text-muted-foreground">Published by channel: {byChannel.length ? byChannel.map((x) => `${CHANNELS[x.ch].label} ${x.n}`).join(" · ") : "none yet"}.</p>
        <p className="mt-1 text-xs text-muted-foreground">Reach, clicks and leads per post need connected platform accounts; no engagement numbers are shown until then.</p>
      </CollapsiblePanel>
      {current && <PostDialog post={current} dealershipId={dealershipId} me={me} manager={manager} repSelf={!!settings.data?.rep_self_approve_personal} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PostDialog({ post, dealershipId, me, manager, repSelf, onClose }: { post: Post; dealershipId: string; me: string; manager: boolean; repSelf: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const save = useServerFn(saveMarketingDraft); const move = useServerFn(transitionMarketingPost); const checkCopy = useServerFn(checkMarketingCopy);
  const promos = useActivePromos(dealershipId);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const author = post.author_id === me;
  const editable = author && (post.status === "draft" || post.status === "rejected");
  const [f, setF] = useState({ title: post.title, body: post.body, hashtags: post.hashtags.join(" "), media: post.media_concept, scope: post.scope, channel: post.channel, promotionId: post.promotion_id ?? "" });
  const [reason, setReason] = useState(""); const [when, setWhen] = useState(""); const [url, setUrl] = useState("");
  const versions = useQuery({ queryKey: ["mkt-versions", post.id, post.version, post.status], queryFn: async () => (await supabase.from("marketing_post_versions").select("id, version, status, note, created_at, changed_by").eq("post_id", post.id).order("created_at", { ascending: false })).data ?? [] });
  const refresh = () => qc.invalidateQueries({ queryKey: postsKey(dealershipId) });
  const actions = allowedActions({ status: post.status, scope: post.scope, author, offer: isOfferPost(postText(post), post.promotion_id) }, { manager, repSelfApprovePersonal: repSelf });
  const run = async (action: "submit" | "approve" | "reject" | "schedule" | "mark_published" | "mark_failed" | "reopen") => {
    try {
      const r = await move({ data: { postId: post.id, action, ...(reason ? { reason } : {}), ...(when ? { when: new Date(when).toISOString() } : {}), ...(url ? { url } : {}) } });
      toast.success(`Now: ${STATUS_LABEL[r.status as PostStatus]}`); setReason(""); setUrl(""); refresh();
    } catch (e) { toast.error((e as Error).message); }
  };
  const saveEdit = async () => {
    try {
      const r = await save({ data: { dealershipId, postId: post.id, scope: f.scope, aiGenerated: post.ai_generated, draft: { channel: f.channel, title: f.title, body: f.body, hashtags: f.hashtags.split(/\s+/).filter(Boolean).map((h) => h.startsWith("#") ? h : `#${h}`), media_concept: f.media, vehicle_ids: post.vehicle_ids, photo_ids: post.photo_ids, promotion_id: f.promotionId || null } } });
      toast.success(r.flags.some((x) => x.block) ? "Saved — flagged items still need fixing" : "Saved new version"); refresh();
    } catch (e) { toast.error((e as Error).message); }
  };
  /** Offer posts are re-checked on the server (promotion still approved, active and worded as entered) before any publish-ready copy leaves. */
  const guarded = async (go: () => void) => {
    try { const r = await checkCopy({ data: { postId: post.id } }); setCopyNote(r.reason); if (!r.reason) go(); }
    catch (e) { toast.error((e as Error).message); }
  };
  const draftOffer = isOfferPost(`${f.title}\n${f.body}\n${f.hashtags}`, null);
  const exportTxt = () => { const b = new Blob([`${fullText(post)}\n\nMedia: ${post.media_concept}\n`], { type: "text/plain" }); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${post.channel}-post-v${post.version}.txt`; a.click(); };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2"><ChannelChip ch={post.channel} /><StatusChip s={post.status} />{post.ai_generated && <AiTag />}<span className="text-sm text-muted-foreground">v{post.version}</span></DialogTitle>
          <DialogDescription>{post.scope === "official" ? "Dealership official post — manager approval required." : "Personal salesperson post."} {post.rejection_reason && <span className="block font-semibold text-destructive">Changes requested: {post.rejection_reason}</span>}{post.failure_reason && post.status === "failed" && <span className="block text-destructive">Failed: {post.failure_reason}</span>}</DialogDescription>
        </DialogHeader>
        <Flags flags={post.guard_flags} />
        {editable ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div><Label htmlFor="mk-ch">Channel</Label><select id="mk-ch" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as Channel })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">{CHANNEL_IDS.map((c) => <option key={c} value={c}>{CHANNELS[c].label}</option>)}</select></div>
              <div><Label htmlFor="mk-sc">Post as</Label><select id="mk-sc" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value as "personal" | "official" })} className="h-9 w-full rounded-md border bg-background px-2 text-sm"><option value="personal">My personal account</option><option value="official">Dealership official</option></select></div>
            </div>
            <div><Label htmlFor="mk-t">Title</Label><Input id="mk-t" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
            <div><Label htmlFor="mk-b">Text <span className="text-muted-foreground">({f.body.length}/{CHANNELS[f.channel].max})</span></Label><Textarea id="mk-b" rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
            <div><Label htmlFor="mk-h">Hashtags</Label><Input id="mk-h" value={f.hashtags} onChange={(e) => setF({ ...f, hashtags: e.target.value })} /></div>
            <div><Label htmlFor="mk-m">Image / video concept</Label><Textarea id="mk-m" rows={2} value={f.media} onChange={(e) => setF({ ...f, media: e.target.value })} /></div>
            <div>
              <Label htmlFor="mk-pr">Approved promotion</Label>
              <select id="mk-pr" value={f.promotionId} onChange={(e) => setF({ ...f, promotionId: e.target.value })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                <option value="">No promotion</option>
                {f.promotionId && !promos.data?.some((x) => x.id === f.promotionId) && <option value={f.promotionId}>Selected promotion (no longer approved or active)</option>}
                {promos.data?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
              {draftOffer && !f.promotionId && <p role="status" className="mt-1 rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive">This text mentions a discount, rebate or savings offer. Pick a current approved promotion and use its exact wording, or remove the claim. {promos.data?.length ? "" : "No approved promotion is active right now — ask a manager to add one."}</p>}
              {!!f.promotionId && <p className="mt-1 text-xs text-muted-foreground">Keep the promotion's wording and disclosure exactly as the manager entered them. A manager reviews every offer post.</p>}
            </div>
            <Button onClick={saveEdit} variant="outline">Save new version</Button>
          </div>
        ) : (
          <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
            {post.title && <p className="font-semibold">{post.title}</p>}
            <p className="whitespace-pre-wrap">{post.body}</p>
            {!!post.hashtags.length && <p className="text-primary">{post.hashtags.join(" ")}</p>}
            {post.media_concept && <p className="text-xs text-muted-foreground"><b>Media concept:</b> {post.media_concept}</p>}
            {post.published_url && <a href={post.published_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Live post <ExternalLink className="size-3" /></a>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => guarded(() => { navigator.clipboard.writeText(fullText(post)); toast.success("Copied for manual posting"); })}><Copy className="size-3.5" />Copy</Button>
          <Button size="sm" variant="outline" onClick={() => guarded(exportTxt)}><Download className="size-3.5" />Export</Button>
          {actions.includes("submit") && <Button size="sm" onClick={() => run("submit")}>Submit for approval</Button>}
          {actions.includes("approve") && <Button size="sm" onClick={() => run("approve")}>Approve</Button>}
          {actions.includes("reopen") && <Button size="sm" variant="ghost" onClick={() => run("reopen")}>Move back to draft</Button>}
        </div>
        {copyNote && <p role="alert" className="rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive">{copyNote}</p>}
        {actions.includes("reject") && <div className="flex gap-2"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What needs to change?" aria-label="Rejection reason" /><Button size="sm" variant="destructive" disabled={!reason.trim()} onClick={() => run("reject")}>Request changes</Button></div>}
        {actions.includes("schedule") && (
          <div className="space-y-2 rounded-xl border p-3">
            <div className="flex flex-wrap items-end gap-2"><div><Label htmlFor="mk-w">Planned time</Label><Input id="mk-w" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div><Button size="sm" variant="outline" disabled={!when} onClick={() => run("schedule")}>Schedule</Button></div>
            <p className="text-[11px] text-muted-foreground">{CHANNELS[post.channel].label} isn't connected — scheduling adds it to the calendar; you post it yourself.</p>
            <div className="flex flex-wrap items-end gap-2"><div className="min-w-0 flex-1"><Label htmlFor="mk-u">Live post link</Label><Input id="mk-u" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></div><Button size="sm" disabled={!/^https:\/\//.test(url)} onClick={() => run("mark_published")}>Mark published</Button></div>
            <div className="flex gap-2"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why it wasn't posted (optional)" aria-label="Failure reason" /><Button size="sm" variant="ghost" onClick={() => run("mark_failed")}>Mark failed</Button></div>
          </div>
        )}
        <details className="rounded-xl border p-3 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-semibold"><History className="size-4" />Version & approval history ({versions.data?.length ?? 0})</summary>
          <ul className="mt-2 space-y-1 text-xs">{versions.data?.map((v) => <li key={v.id} className="flex justify-between gap-2"><span>v{v.version} · {v.note}</span><span className="text-muted-foreground">{new Date(v.created_at).toLocaleString()}</span></li>)}</ul>
        </details>
      </DialogContent>
    </Dialog>
  );
}

/** Compact dashboard card for My Day. */
export function MarketingStudioPanel({ dealershipId, me }: { dealershipId: string; me: string }) {
  const posts = usePosts(dealershipId);
  const mine = (posts.data ?? []).filter((p) => p.author_id === me);
  const n = (s: PostStatus[]) => mine.filter((p) => s.includes(p.status)).length;
  return (
    <CollapsiblePanel id="marketing" title="AI Marketing Studio" icon={<Megaphone className="size-4" />} tone="violet"
      summary={`${n(["draft", "rejected"])} drafts · ${n(["submitted"])} awaiting approval · ${n(["scheduled"])} scheduled`}
      action={<Link to="/c/$dealershipId/marketing" params={{ dealershipId }} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"><Sparkles className="size-3.5" />Open</Link>}>
      <div data-crm-surface="metric-strip" className="mb-3 grid grid-cols-3 gap-2 text-center">
        {([["Drafts", ["draft", "rejected"], "blue"], ["Awaiting", ["submitted"], "amber"], ["Scheduled", ["scheduled"], "teal"]] as const).map(([l, s, t]) => (
          <div data-crm-surface="metric" key={l} className={cn("rounded-xl py-2", TONE[t].chip)}><p className="font-display text-xl font-bold">{n([...s])}</p><p className="text-[10px] font-semibold uppercase">{l}</p></div>
        ))}
      </div>
      <MarketingChat dealershipId={dealershipId} compact />
    </CollapsiblePanel>
  );
}
