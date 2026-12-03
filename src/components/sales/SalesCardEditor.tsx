import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Camera, Copy, Download, ExternalLink, Printer, } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAvatarUrl } from "@/lib/cards/avatar";
import { prepareCardPhoto } from "@/lib/sales/card-photo";
import { cardQrReady } from "@/lib/sales/card-assignment";
import { LANYARD_SIZES, likelyDuplicateCards, cardInitials, cardPhotoProblem, salesCardUrl, salesCardPath, type LanyardSizeId } from "@/lib/sales/card";
import { badgeQr, printBadges, reserveBadgeWindow, type BadgeData, type BadgePrintOptions } from "@/lib/sales/lanyard";
import logo from "@/assets/dealeriq-platform-silver-logo.png.asset.json";

export type SalesCardRow = { user_id: string; linked_user_id?: string | null; managed_by?: string | null; token: string; display_name: string; title: string | null; phone: string | null; email: string | null; bio: string | null; bio_es?: string | null; avatar_path: string | null; active: boolean; assigned_rep?: string | null; awaiting_first_link?: boolean };
export const logoAbs = () => new URL(logo.url, window.location.origin).href;

export function LanyardSizePicker({ value, onChange }: { value: LanyardSizeId; onChange: (v: LanyardSizeId) => void }) {
  return <select aria-label="Badge size" value={value} onChange={(e) => onChange(e.target.value as LanyardSizeId)} className="h-9 rounded-md border bg-background px-2 text-sm">
    {LANYARD_SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
  </select>;
}

/** Copies + start slot + plain-paper alignment test, shown only for the Avery 5390 sheet format. */
export function BadgeSheetOptions({ size, value, onChange }: { size: LanyardSizeId; value: BadgePrintOptions; onChange: (v: BadgePrintOptions) => void }) {
  return <div className="w-full space-y-2 text-xs">
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-1">Copies each <input type="number" min={1} max={80} value={value.copies ?? 1} onChange={(e) => onChange({ ...value, copies: Number(e.target.value) })} className="h-8 w-16 rounded-md border bg-background px-2" /></label>
      {size === "avery5390" && <label className="flex items-center gap-1">Start at slot <select value={value.startSlot ?? 1} onChange={(e) => onChange({ ...value, startSlot: Number(e.target.value) })} className="h-8 rounded-md border bg-background px-2">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
      {size === "avery5390" && <Button type="button" size="sm" variant="outline" onClick={() => void runBadgePrint([], "avery5390", { alignmentTest: true })}>Print alignment test (plain paper)</Button>}
    </div>
    {size === "avery5390" && <p className="text-muted-foreground">Avery 5390 sheet: slots run left→right, top→bottom (1–2 top row … 7–8 bottom). In the print dialog choose US Letter, Scale <b>Actual size / 100%</b> (not “Fit”), margins None and turn <b>headers and footers off</b>. Print the alignment test on plain paper first and hold it behind a 5390 sheet. Each badge prints sideways — turn the removed insert clockwise so it reads upright (2¼ × 3½ in portrait).</p>}
  </div>;
}

export async function runBadgePrint(cards: (BadgeData & { avatar_path?: string | null })[], size: LanyardSizeId, opts: BadgePrintOptions = {}) {
  let w: Window;
  try { w = reserveBadgeWindow(); } catch (e) { toast.error((e as Error).message); return; }
  try {
    // Same saved card photo; a photo the viewer isn't allowed to read simply prints without it.
    const paths = cards.map((c) => c.avatar_path).filter((p): p is string => !!p);
    const signed = paths.length ? (await supabase.storage.from("staff-photos").createSignedUrls(paths, 600)).data ?? [] : [];
    const url = new Map(signed.filter((s) => s.signedUrl && !s.error).map((s) => [s.path, s.signedUrl]));
    await printBadges(w, cards.map((c) => ({ ...c, photo: c.avatar_path ? url.get(c.avatar_path) ?? null : null })), size, logoAbs(), opts);
  } catch { w.close(); toast.error("Badges could not be prepared."); }
}

/** Edit exactly one internal-sales card, identified by its permanent card id (`ownerId` = diq_sales_cards.user_id).
 * `create` makes a NEW separate record: linked to an existing Sales account (`link`), or an admin-managed person with no account. */
export function SalesCardEditor({ ownerId, self, fallbackName, fallbackEmail, create, actorId, roster, onSaved, canPhoto }: {
  ownerId: string; self: boolean; fallbackName?: string; fallbackEmail?: string;
  create?: { link: string | null }; actorId?: string; roster?: readonly SalesCardRow[]; onSaved?: (cardId: string, name: string) => void; canPhoto?: boolean;
}) {
  const qc = useQueryClient();
  const photoOk = self || !!canPhoto;
  const card = useQuery({ queryKey: ["diq-sales-card", ownerId], enabled: !create, queryFn: async () => { const r = await supabase.from("diq_sales_cards").select("*").eq("user_id", ownerId).maybeSingle(); if (r.error) throw r.error; return r.data as SalesCardRow | null; } });
  const c = create ? null : card.data;
  // Admin-managed cards (no own account) need an explicit assigned rep; linked cards always belong to their account.
  const managed = create ? !create.link : !!c && !c.linked_user_id;
  const reps = useQuery({ queryKey: ["diq-sales-card-reps"], enabled: managed, queryFn: async () => { const r = await supabase.rpc("diq_sales_card_reps"); if (r.error) throw r.error; return r.data ?? []; } });
  const [repPick, setRepPick] = useState("");
  useEffect(() => { setRepPick(c?.assigned_rep ?? ""); }, [c?.user_id, c?.assigned_rep]);
  const avatar = useAvatarUrl(photoOk ? c?.avatar_path : null);
  const [qr, setQr] = useState<string | null>(null);
  const [size, setSize] = useState<LanyardSizeId>("badge4x3");
  const [sheetOpts, setSheetOpts] = useState<BadgePrintOptions>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (c) void badgeQr(c.token).then(setQr); }, [c?.token]);
  const live = c ? salesCardUrl(c.token) : "";
  const previewUrl = c && typeof window !== "undefined" ? `${window.location.origin}${salesCardPath(c.token)}` : "";

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const t = (k: string, n: number) => String(f.get(k) ?? "").trim().slice(0, n) || null;
    const fields = { display_name: t("display_name", 80) ?? "", title: t("title", 80), phone: t("phone", 40), email: t("email", 200), bio: t("bio", 400), bio_es: t("bio_es", 400) };
    if (!fields.display_name) { toast.error("Name on card is required."); return; }
    const dupes = likelyDuplicateCards(fields.display_name, roster ?? [], c?.user_id ?? null);
    if (dupes.length && !window.confirm(`Another saved card is already named “${fields.display_name}”. Save this as a SEPARATE person anyway? (Choose Cancel and pick their card from the list to edit them instead.)`)) return;
    if (create && !create.link && !actorId) { toast.error("Sign-in required."); return; }
    if (create && !create.link && !repPick && !window.confirm("This person will be approved as a Sales rep using the card's email as their login email. If that login exists it connects now; otherwise when they sign in with it. Use Sales Team → Change login email if they sign in with a different email. Continue?")) return;
    const row = !create ? { ...fields, user_id: ownerId } : create.link ? { ...fields, user_id: create.link } : { ...fields, user_id: crypto.randomUUID(), ...(actorId ? { managed_by: actorId } : {}), assigned_rep: repPick || null };
    // Update only the selected card by its id, and confirm exactly that row was saved.
    const res = c ? await supabase.from("diq_sales_cards").update(fields).eq("user_id", c.user_id).select("user_id, display_name")
      : await supabase.from("diq_sales_cards").insert(row).select("user_id, display_name");
    const saved = res.data?.[0];
    if (res.error || !saved) { toast.error(res.error && !/row-level|permission/i.test(res.error.message) ? res.error.message : "You don't have permission to save this card — nothing was changed."); return; }
    // AFTER INSERT onboarding may link/activate a card after RETURNING is evaluated; read its final state independently.
    const final = await supabase.from("diq_sales_cards").select("active, assigned_rep").eq("user_id", saved.user_id).single();
    if (final.error) toast.warning(`Card saved for ${saved.display_name}; its QR status could not be checked. Refresh before printing.`);
    else toast.success(c ? `Saved under ${saved.display_name}.` : `New card created for ${saved.display_name} — ${cardQrReady(final.data) ? "QR ready" : "card is off until its verified rep is linked and activation is allowed"}.`);
    qc.invalidateQueries({ queryKey: ["diq-sales-card", saved.user_id] }); qc.invalidateQueries({ queryKey: ["diq-sales-card-roster"] }); qc.invalidateQueries({ queryKey: ["diq-sales-card-all"] });
    onSaved?.(saved.user_id, saved.display_name);
  }
  async function assignRep() {
    if (!c || !repPick || repPick === c.assigned_rep) return;
    const rep = reps.data?.find((x) => x.user_id === repPick);
    if (!window.confirm(`Assign this card and its printed QR to ${rep?.full_name || rep?.email || "this rep"}? New dealership contacts from it will go to their leads.`)) return;
    const { error } = await supabase.rpc("diq_sales_card_assign", { _card: c.user_id, _rep: repPick });
    if (error) { toast.error(error.message); return; }
    toast.success("Assigned sales rep saved.");
    qc.invalidateQueries({ queryKey: ["diq-sales-card", c.user_id] }); qc.invalidateQueries({ queryKey: ["diq-sales-card-all"] });
  }
  async function toggle(active: boolean) {
    const { error } = await supabase.from("diq_sales_cards").update({ active }).eq("user_id", ownerId);
    if (error) toast.error(error.message); else (qc.invalidateQueries({ queryKey: ["diq-sales-card", ownerId] }), qc.invalidateQueries({ queryKey: ["diq-sales-card-all"] }));
  }
  async function upload(file: File | undefined) {
    if (!file || !c) return;
    const problem = cardPhotoProblem(file); if (problem) { toast.error(problem); return; }
    setBusy(true);
    let blob: Blob;
    try { blob = await prepareCardPhoto(file); } catch (e) { setBusy(false); toast.error((e as Error).message); return; }
    const path = `${ownerId}/sales-card-${Date.now()}.jpg`;
    const up = await supabase.storage.from("staff-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) { setBusy(false); toast.error(up.error.message); return; }
    const old = c.avatar_path;
    const { error } = await supabase.from("diq_sales_cards").update({ avatar_path: path }).eq("user_id", ownerId);
    if (error) { await supabase.storage.from("staff-photos").remove([path]); toast.error(error.message); }
    else { if (old) await supabase.storage.from("staff-photos").remove([old]); toast.success("Photo updated."); (qc.invalidateQueries({ queryKey: ["diq-sales-card", ownerId] }), qc.invalidateQueries({ queryKey: ["diq-sales-card-all"] })); }
    setBusy(false);
  }
  async function removePhoto() {
    if (!c?.avatar_path) return;
    const { error } = await supabase.from("diq_sales_cards").update({ avatar_path: null }).eq("user_id", ownerId);
    if (error) { toast.error(error.message); return; }
    if (photoOk) await supabase.storage.from("staff-photos").remove([c.avatar_path]);
    toast.success("Photo removed."); (qc.invalidateQueries({ queryKey: ["diq-sales-card", ownerId] }), qc.invalidateQueries({ queryKey: ["diq-sales-card-all"] }));
  }

  if (!create && card.isPending) return <p role="status" className="text-muted-foreground">Loading card…</p>;
  if (card.isError) return <p role="alert" className="text-destructive">This card could not be loaded.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={save} className="space-y-3 rounded-xl border bg-card p-5 shadow-card">
        <h2 className="font-semibold">{create ? "New person’s card" : self ? "Your card (signed-in account)" : `Editing: ${c?.display_name ?? "card"}`}</h2>
        <p className="text-xs text-muted-foreground">Everything here is public on your card. Use only a phone and email you're approved to share.</p>
        <div><Label htmlFor="display_name">Name on card</Label><Input id="display_name" name="display_name" required maxLength={80} defaultValue={c?.display_name ?? fallbackName ?? ""} /></div>
        <div><Label htmlFor="title">Title</Label><Input id="title" name="title" maxLength={80} defaultValue={c?.title ?? ""} placeholder="DealerIQ Sales" /></div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><Label htmlFor="phone">Public phone</Label><Input id="phone" name="phone" type="tel" maxLength={40} defaultValue={c?.phone ?? ""} /></div>
          <div><Label htmlFor="email">Public email</Label><Input id="email" name="email" type="email" maxLength={200} defaultValue={c?.email ?? fallbackEmail ?? ""} /></div>
        </div>
        <div><Label htmlFor="bio">Short intro</Label><Textarea id="bio" name="bio" rows={2} maxLength={400} defaultValue={c?.bio ?? ""} /></div>
        <div><Label htmlFor="bio_es">Short intro (Spanish)</Label><Textarea id="bio_es" name="bio_es" rows={2} maxLength={400} defaultValue={c?.bio_es ?? ""} placeholder="Shown when visitors pick Español" /></div>
        {managed && (
          <div className="space-y-1 rounded-md border p-3">
            <Label htmlFor="assigned_rep">Assigned sales rep</Label>
            <select id="assigned_rep" value={repPick} onChange={(e) => setRepPick(e.target.value)} className="h-10 w-full rounded-md border bg-background px-2 text-sm">
              <option value="">— Needs rep link —</option>
              {(reps.data ?? []).map((x) => <option key={x.user_id} value={x.user_id}>{(x.full_name || x.email) + (x.role === "platform_admin" ? " (platform admin)" : ` (${x.role})`)}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">Dealerships that contact this card or its QR go to this person's My Leads. Editing the name or contact never changes it.</p>
            {reps.isSuccess && reps.data.length <= 1 && <p role="alert" className="text-xs text-amber-600">No other Sales team member has an account with Sales access yet. The person must sign up and be granted access in Team Access before their card can be linked to them.</p>}
            {!repPick && <p role="alert" className="text-xs font-semibold text-amber-600">Pre-approved: connects automatically when this person signs in with their login email (Sales Team → Change login email if it differs). The QR remains unavailable until that verified link is complete.{!c?.email && create == null ? " Add a public email or set their login email in Sales Team." : ""}</p>}
            {c && repPick && repPick !== (c.assigned_rep ?? "") && <Button type="button" size="sm" onClick={assignRep}>Save assigned rep</Button>}
          </div>
        )}
        <Button type="submit">{c ? "Save card" : "Create card"}</Button>
        {c && photoOk && (
          <div className="space-y-2 border-t pt-3">
            <h3 className="text-sm font-semibold">Profile photo</h3>
            <p className="text-xs text-muted-foreground">One photo for your card, its public page and your printed badge. Take one with your phone or pick a file; it's cropped square and resized automatically.</p>
            <div className="flex flex-wrap items-center gap-3">
              {avatar.data ? <img src={avatar.data} alt="Your card photo" width={72} height={72} className="size-18 shrink-0 rounded-full object-cover" />
                : <div aria-label="No photo yet" className="grid size-18 shrink-0 place-items-center rounded-full bg-muted font-display text-xl font-bold text-muted-foreground">{cardInitials(c.display_name)}</div>}
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"><Camera className="size-4" />{busy ? "Uploading…" : c.avatar_path ? "Change photo" : "Add photo"}
                <input type="file" accept="image/*" className="sr-only" aria-label="Choose card photo" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {c.avatar_path && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={removePhoto}>Remove photo</Button>}
            </div>
          </div>
        )}
        {!c && (
          <div className="space-y-1 border-t pt-3">
            <h3 className="text-sm font-semibold">Profile photo</h3>
            <p className="text-sm text-muted-foreground">Click <strong>Create card</strong> above first. The Add photo button appears here right after your card is saved.</p>
          </div>
        )}
        {c && !photoOk && c.avatar_path && <Button type="button" variant="ghost" size="sm" onClick={removePhoto}>Remove photo</Button>}
      </form>
      {c ? (
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-card">
          <h2 className="font-semibold">QR & lanyard badge</h2>
          <div className="flex flex-wrap items-start gap-4">
            {qr && <img src={qr} alt="Card QR code" width={160} height={160} className="size-40 rounded bg-white" />}
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <p className="break-all font-mono text-xs">{live}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(live); toast.success("Link copied."); }}><Copy className="mr-1 size-4" />Copy link</Button>
                {qr && <Button size="sm" variant="outline" asChild><a href={qr} download="dealeriq-card-qr.png"><Download className="mr-1 size-4" />QR PNG</a></Button>}
                <Button size="sm" variant="outline" asChild><a href={previewUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 size-4" />Open card</a></Button>
              </div>
              <label className="flex items-center gap-2 text-xs"><Switch checked={c.active} onCheckedChange={toggle} aria-label="Card active" />{c.active ? "Card is live" : "Card is off — the QR shows “not available”"}</label>
              {c.awaiting_first_link && <div className="space-y-2"><p className="text-xs">This new card will turn on after its approved, verified salesperson is linked.</p><Button type="button" size="sm" variant="outline" onClick={() => void toggle(false)}>Keep card off after linking</Button></div>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <LanyardSizePicker value={size} onChange={setSize} />
            <Button onClick={() => void runBadgePrint([c], size, sheetOpts)}><Printer className="mr-1 size-4" />Print lanyard badge</Button>
            <BadgeSheetOptions size={size} value={sheetOpts} onChange={setSheetOpts} />
          </div>
          <p className="text-xs text-muted-foreground">Printed QR links to newlook.dealeriq.co, which never changes. Print at 100% / actual size. The link stays the same if you edit your card.</p>
        </section>
      ) : <section className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Create the card to get a permanent QR code and lanyard badge.</section>}
    </div>
  );
}
