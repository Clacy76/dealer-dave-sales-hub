import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Camera, Copy, Download, Eye, UserRound, Users, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useWorkspace } from "@/lib/use-workspace";
import { avatarProblem, useAvatarUrl } from "@/lib/cards/avatar";
import { CardQrActions } from "@/components/cards/CardQrActions";
import { CardLanyardActions } from "@/components/cards/CardLanyardActions";
import { TeamLanyardSheet } from "@/components/cards/TeamLanyardSheet";
import { SocialProfileLinks } from "@/components/cards/SocialProfileLinks";
import { BackupEmailCard } from "@/components/cards/BackupEmailCard";
import { businessCardUrl } from "@/lib/cards/card-url";
import { prepareTeamCards } from "@/lib/cards/prepare-team-cards";
import { isDealerManager } from "@/lib/team/roles";

export function ProfilePage({ dealershipId }: { dealershipId: string }) {
  const { user, dealership, roles, loading } = useWorkspace(dealershipId);
  const qc = useQueryClient();
  const canPrepareTeam = isDealerManager(roles);
  const cardSection = useRef<HTMLElement>(null);
  const profileSave = useMutation({
    mutationFn: async (fields: { name: string; title: string; phone: string }) => {
      const { error } = await supabase.rpc("save_my_profile_and_card", { _dealer: dealershipId, _name: fields.name, _title: fields.title, _phone: fields.phone });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["my-profile"] }),
        qc.invalidateQueries({ queryKey: ["my-card"] }),
        qc.invalidateQueries({ queryKey: ["dealership-cards", dealershipId] }),
        qc.invalidateQueries({ queryKey: ["team", dealershipId] }),
      ]);
      toast.success("Profile and QR card saved together.");
      cardSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
  const profile = useQuery({ queryKey: ["my-profile", user.id], queryFn: async () => (await supabase.from("profiles").select("full_name, email, title, phone, avatar_path").eq("id", user.id).single()).data });
  const card = useQuery({ queryKey: ["my-card", dealershipId, user.id], queryFn: async () => (await supabase.from("business_cards").select("*").eq("dealership_id", dealershipId).eq("user_id", user.id).maybeSingle()).data });
  const savedCards = useQuery({
    queryKey: ["dealership-cards", dealershipId, user.id, canPrepareTeam],
    enabled: !loading,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      await prepareTeamCards(roles, () => supabase.rpc("prepare_dealership_profile_cards", { _dealer: dealershipId }));
      const rows = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("business_cards")
          .select("id,user_id,display_name,title,token,active,phone,email")
          .eq("dealership_id", dealershipId).order("display_name").order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 500) return rows;
      }
    },
  });
  useEffect(() => {
    if (canPrepareTeam && savedCards.dataUpdatedAt) void qc.invalidateQueries({ queryKey: ["my-card", dealershipId, user.id] });
  }, [canPrepareTeam, savedCards.dataUpdatedAt, qc, dealershipId, user.id]);
  const stats = useQuery({
    queryKey: ["card-stats", card.data?.id], enabled: !!card.data,
    queryFn: async () => {
      if (!card.data) return { views: 0, leads: 0 };
      const { data } = await supabase.from("card_events").select("kind").eq("card_id", card.data.id);
      return { views: data?.filter((e) => e.kind === "view").length ?? 0, leads: data?.filter((e) => e.kind !== "view").length ?? 0 };
    },
  });
  const avatar = useAvatarUrl(profile.data?.avatar_path);
  const [busy, setBusy] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const url = card.data ? businessCardUrl(card.data.token) : "";
  useEffect(() => { if (url) QRCode.toDataURL(url, { margin: 4, width: 512, errorCorrectionLevel: "M" }).then(setQr); }, [url]);

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    const problem = avatarProblem(file);
    if (problem) { toast.error(problem); return; }
    setBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("staff-photos").upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); toast.error(up.error.message); return; }
    const old = profile.data?.avatar_path;
    const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id);
    if (error) { await supabase.storage.from("staff-photos").remove([path]); toast.error(error.message); }
    else { if (old) await supabase.storage.from("staff-photos").remove([old]); toast.success("Photo updated."); qc.invalidateQueries({ queryKey: ["my-profile"] }); }
    setBusy(false);
  }
  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (profileSave.isPending) return;
    profileSave.mutate({ name: String(f.get("name") ?? "").trim(), title: String(f.get("title") ?? "").trim(), phone: String(f.get("phone") ?? "").trim() });
  }
  async function saveCard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const fields = { display_name: String(f.get("display_name")).trim().slice(0, 80), title: String(f.get("ctitle")).trim().slice(0, 80) || null, phone: String(f.get("cphone")).trim().slice(0, 40) || null, email: String(f.get("cemail")).trim().slice(0, 200) || null, bio: String(f.get("bio")).trim().slice(0, 400) || null };
    if (!fields.display_name) { toast.error("Card name is required."); return; }
    if (savingCard) return;
    setSavingCard(true);
    const { error } = card.data
      ? await supabase.from("business_cards").update(fields).eq("id", card.data.id).select("id").single()
      : await supabase.from("business_cards").insert({ ...fields, dealership_id: dealershipId, user_id: user.id }).select("id").single();
    setSavingCard(false);
    if (error) toast.error(error.message); else { toast.success("Card saved."); qc.invalidateQueries({ queryKey: ["my-card"] }); qc.invalidateQueries({ queryKey: ["dealership-cards", dealershipId] }); }
  }
  async function toggleActive(active: boolean) {
    if (!card.data) return;
    const { error } = await supabase.from("business_cards").update({ active }).eq("id", card.data.id).select("id").single();
    if (error) toast.error(error.message); else { qc.invalidateQueries({ queryKey: ["my-card"] }); qc.invalidateQueries({ queryKey: ["dealership-cards", dealershipId] }); }
  }
  if (profile.isLoading || card.isLoading) return <p role="status" className="text-muted-foreground">Loading…</p>;
  const p = profile.data; const c = card.data;
  return (
    <>
      <PageHeader title="My Profile & Card" description="Your photo and details appear on your dashboard and on your public digital business card." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-card">
          <h2 className="mb-4 font-semibold">Profile</h2>
          <div className="mb-4 flex items-center gap-4">
            {avatar.data ? <img src={avatar.data} alt="Your profile photo" width={80} height={80} className="size-20 rounded-full object-cover ring-2 ring-primary/30" />
              : <div className="grid size-20 place-items-center rounded-full bg-muted"><UserRound className="size-8 text-muted-foreground" /></div>}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
              <Camera className="size-4" />{busy ? "Uploading…" : "Upload photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Upload profile photo" disabled={busy} onChange={(e) => uploadPhoto(e.target.files?.[0])} />
            </label>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">JPG, PNG or WebP up to 2 MB. Stored privately; only teammates and your active card can show it.</p>
          <form onSubmit={saveProfile} className="space-y-3">
            <div><Label htmlFor="name">Full name</Label><Input id="name" name="name" defaultValue={p?.full_name ?? ""} maxLength={80} /></div>
            <div><Label htmlFor="title">Title</Label><Input id="title" name="title" defaultValue={p?.title ?? ""} maxLength={80} placeholder="Sales Consultant" /></div>
            <div><Label htmlFor="phone">Phone</Label><Input id="phone" name="phone" defaultValue={p?.phone ?? ""} maxLength={40} /></div>
            <div><Label>Sign-in email</Label><Input value={p?.email ?? ""} disabled /></div>
            <div><Label>Dealership</Label><Input value={dealership?.name ?? ""} disabled /></div>
            <p className="text-xs text-muted-foreground">Saving also fills your digital card and prepares its QR code. Your name, title, phone and sign-in email become your card contact details. Existing QR links stay the same.</p>
            <Button type="submit" disabled={profileSave.isPending}>{profileSave.isPending ? "Saving…" : "Save profile"}</Button>
            {profileSave.isError && <p role="alert" className="text-sm text-destructive">{profileSave.error.message}</p>}
          </form>
        </section>
        <section ref={cardSection} className="rounded-xl border bg-card p-5 shadow-card">
          <h2 className="mb-1 font-semibold">Digital business card</h2>
          <p className="mb-4 text-xs text-muted-foreground">Customers who scan your QR see your card. A lead is created only when they submit the form and agree to be contacted; it's assigned to you and credited to your card.</p>
          {c && (
            <div className="mb-4 flex flex-wrap items-start gap-4 rounded-lg bg-muted/40 p-3">
              {qr && <img src={qr} alt="Your card QR code" width={128} height={128} className="size-32 rounded bg-background" />}
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                <p className="truncate font-mono text-xs">{url}</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(url); toast.success("Link copied."); }}><Copy className="mr-1 size-4" />Copy link</Button>
                  {qr && <Button size="sm" variant="outline" asChild><a href={qr} download="my-card-qr.png"><Download className="mr-1 size-4" />QR PNG</a></Button>}
                  <Button size="sm" variant="outline" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 size-4" />Open</a></Button>
                  <CardQrActions token={c.token} name={c.display_name} title={c.title} dealershipName={dealership?.name ?? ""} />
                  <CardLanyardActions dealershipId={dealershipId} card={c} dealershipName={dealership?.name ?? ""} />
                </div>
                <div className="flex gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><Eye className="size-3" />{stats.data?.views ?? 0} views</span><span className="flex items-center gap-1"><Users className="size-3" />{stats.data?.leads ?? 0} contact requests</span></div>
                <label className="flex items-center gap-2 text-xs"><Switch checked={c.active} onCheckedChange={toggleActive} aria-label="Card active" />{c.active ? "Card is live" : "Card is off"}</label>
              </div>
            </div>
          )}
          <form key={c?.updated_at ?? "new"} onSubmit={saveCard} className="space-y-3">
            <div><Label htmlFor="display_name">Name on card</Label><Input id="display_name" name="display_name" required defaultValue={c?.display_name ?? p?.full_name ?? ""} maxLength={80} /></div>
            <div><Label htmlFor="ctitle">Title on card</Label><Input id="ctitle" name="ctitle" defaultValue={c?.title ?? p?.title ?? ""} maxLength={80} /></div>
            <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="cphone">Public phone</Label><Input id="cphone" name="cphone" defaultValue={c?.phone ?? p?.phone ?? ""} maxLength={40} /></div>
              <div><Label htmlFor="cemail">Public email</Label><Input id="cemail" name="cemail" type="email" defaultValue={c?.email ?? p?.email ?? ""} maxLength={200} /></div>
            </div>
            <div><Label htmlFor="bio">Short intro</Label><Textarea id="bio" name="bio" defaultValue={c?.bio ?? ""} maxLength={400} rows={2} /></div>
            <Button type="submit" disabled={savingCard}>{savingCard ? "Saving…" : c ? "Save card" : "Create my card"}</Button>
          </form>
        </section>
      </div>
      <SocialProfileLinks key={user.id} userId={user.id} />
      <BackupEmailCard key={`backup-${user.id}`} userId={user.id} accountEmail={user.email} />
      <section id="team-lanyards" className="mt-8 min-w-0 scroll-mt-6">
        <h2 className="mb-4 flex items-center gap-2 font-semibold"><Users className="size-5" />Saved salesperson cards{savedCards.data ? ` (${savedCards.data.length})` : ""}</h2>
        <p className="mb-4 text-sm text-muted-foreground">Fill one Avery 5390 sheet with up to eight different salespeople, or choose Print lanyard beside a team member for individual badge sizes and copies.</p>
        {!!savedCards.data?.length && <div className="mb-4"><TeamLanyardSheet dealershipId={dealershipId} key={dealershipId} cards={savedCards.data} dealershipName={dealership?.name ?? ""} /></div>}
        {savedCards.isLoading ? <p role="status" className="text-sm text-muted-foreground">Loading cards…</p>
          : savedCards.isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm"><span>Unable to prepare or load saved cards. {savedCards.error.message}</span><Button variant="outline" size="sm" onClick={() => savedCards.refetch()}>Retry</Button></div>
          : !savedCards.data?.length ? <p className="text-sm text-muted-foreground">No saved salesperson cards for this dealership yet.</p>
          : <ul className="divide-y border-y">
            {savedCards.data.map((saved) => <li key={saved.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="break-words font-medium">{saved.display_name}{saved.user_id === user.id && <span className="ml-2 text-xs text-muted-foreground">Your card</span>}</p>
                {saved.title && <p className="break-words text-sm text-muted-foreground">{saved.title}</p>}
                <p className="text-xs text-muted-foreground">{saved.active ? "Live" : "Off · saved"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CardQrActions token={saved.token} name={saved.display_name} title={saved.title} dealershipName={dealership?.name ?? ""} />
                <CardLanyardActions dealershipId={dealershipId} card={saved} dealershipName={dealership?.name ?? ""} />
                {saved.active && <Button size="sm" variant="outline" asChild><a href={`/card/${saved.token}`} target="_blank" rel="noreferrer" aria-label={`Open ${saved.display_name}'s card`}><ExternalLink className="mr-1 size-4" />Open card</a></Button>}
              </div>
            </li>)}
          </ul>}
      </section>
    </>
  );
}
