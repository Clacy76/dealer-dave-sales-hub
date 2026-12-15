import { useState } from "react";
import { LanyardTemplatePicker } from "./LanyardTemplatePicker";
import { lanyardTemplateFor, lanyardTemplateFields } from "@/lib/cards/lanyard-template";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LANYARD_SIZES, type LanyardSizeId } from "@/lib/sales/card";
import { printBadges, reserveBadgeWindow } from "@/lib/sales/lanyard";
import { dealershipBadge, type DealershipLanyardCard } from "@/lib/cards/lanyard";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/dealeriq-platform-silver-logo.png.asset.json";

export function CardLanyardActions({ card, dealershipName, dealershipId }: { card: DealershipLanyardCard; dealershipName: string; dealershipId?: string }) {
  const [template, setTemplate] = useState(() => lanyardTemplateFor(dealershipId));
  const [size, setSize] = useState<LanyardSizeId>("badge4x3");
  const [copies, setCopies] = useState(1);
  const [startSlot, setStartSlot] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function print(alignmentTest = false) {
    setError("");
    let popup: Window;
    try { popup = reserveBadgeWindow(); popup.opener = null; }
    catch (e) { setError(e instanceof Error ? e.message : "Allow pop-ups to print the lanyard."); return; }
    setBusy(true);
    try {
      let photo: string | null = null;
      if (!alignmentTest) {
        // Read as the viewer under existing profile and private-photo access rules.
        const { data } = await supabase.from("profiles").select("avatar_path").eq("id", card.user_id).maybeSingle();
        if (data?.avatar_path) {
          const signed = await supabase.storage.from("staff-photos").createSignedUrl(data.avatar_path, 600);
          photo = signed.data?.signedUrl ?? null;
        }
      }
      await printBadges(popup, alignmentTest ? [] : [{ ...dealershipBadge(card, dealershipName, photo), ...lanyardTemplateFields(template, dealershipId) }], size,
        new URL(logo.url, window.location.origin).href, { copies, startSlot, alignmentTest });
    } catch {
      popup.close();
      setError("The lanyard could not be prepared. Please try again.");
      toast.error("The lanyard could not be prepared.");
    } finally { setBusy(false); }
  }

  return <Dialog>
    <DialogTrigger asChild><Button size="sm" variant="outline" aria-label={`Print ${card.display_name}'s lanyard`}><Printer className="mr-1 size-4" />Print lanyard</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Print lanyard — {card.display_name}</DialogTitle><DialogDescription>Your existing dealership card QR, name, title, contact details and available profile photo. No new card is created.</DialogDescription></DialogHeader>
      <LanyardTemplatePicker {...(dealershipId ? { dealershipId } : {})} dealershipName={dealershipName} card={card} value={template} onChange={setTemplate} />
      <label className="space-y-1 text-sm">Badge size<select value={size} onChange={e => setSize(e.target.value as LanyardSizeId)} className="block h-9 w-full rounded-md border bg-background px-2">{LANYARD_SIZES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <label className="space-y-1 text-sm">Copies<input type="number" min={1} max={80} value={copies} onChange={e => setCopies(Math.min(80, Math.max(1, Math.trunc(Number(e.target.value)) || 1)))} className="block h-9 w-20 rounded-md border bg-background px-2" /></label>
      {size === "avery5390" && <>
        <label className="space-y-1 text-sm">Start at slot<select value={startSlot} onChange={e => setStartSlot(Number(e.target.value))} className="block h-9 rounded-md border bg-background px-2">{[1,2,3,4,5,6,7,8].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
        <Button variant="outline" disabled={busy} onClick={() => void print(true)}>Print alignment test (plain paper)</Button>
      </>}
      <p className="text-xs text-muted-foreground">Print at Actual size / 100%, not Fit, with margins set to None and headers and footers off. Avery 5390 uses US Letter; start slots run left to right, top to bottom. Test on plain paper first. Smaller badge formats omit the photo to keep the QR readable. An off card stays off.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy} onClick={() => void print()}>{busy ? "Preparing…" : "Print lanyard badge"}</Button>
    </DialogContent>
  </Dialog>;
}