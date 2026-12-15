import { useState } from "react";
import { LanyardTemplatePicker } from "./LanyardTemplatePicker";
import { lanyardTemplateFor, lanyardTemplateFields } from "@/lib/cards/lanyard-template";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { dealershipBadge, type DealershipLanyardCard } from "@/lib/cards/lanyard";
import { printBadges, reserveBadgeWindow } from "@/lib/sales/lanyard";
import logo from "@/assets/dealeriq-platform-silver-logo.png.asset.json";

/** Session-only sheet selection from the current dealership's already-authorized card list. */
export function TeamLanyardSheet({ cards, dealershipName, dealershipId }: { cards: DealershipLanyardCard[]; dealershipName: string; dealershipId?: string }) {
  const [template, setTemplate] = useState(() => lanyardTemplateFor(dealershipId));
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chosen = selected.flatMap(token => cards.filter(card => card.token === token));

  async function print(alignmentTest = false) {
    if (!alignmentTest && (!chosen.length || chosen.length > 8)) return;
    setError("");
    let popup: Window;
    try { popup = reserveBadgeWindow(); popup.opener = null; }
    catch (e) { setError(e instanceof Error ? e.message : "Allow pop-ups to print the sheet."); return; }
    setBusy(true);
    try {
      const badges = alignmentTest ? [] : await Promise.all(chosen.map(async card => {
        // Same viewer-authorized photo reads as individual lanyard printing; no privileged access.
        const { data, error: readError } = await supabase.from("profiles").select("avatar_path").eq("id", card.user_id).maybeSingle();
        if (readError) throw readError;
        let photo: string | null = null;
        if (data?.avatar_path) {
          const signed = await supabase.storage.from("staff-photos").createSignedUrl(data.avatar_path, 600);
          photo = signed.data?.signedUrl ?? null;
        }
        return { ...dealershipBadge(card, dealershipName, photo), ...lanyardTemplateFields(template, dealershipId) };
      }));
      await printBadges(popup, badges, "avery5390", new URL(logo.url, window.location.origin).href,
        { copies: 1, startSlot: 1, alignmentTest });
    } catch {
      popup.close();
      setError("The sheet could not be prepared. Please try again.");
    } finally { setBusy(false); }
  }

  return <Dialog>
    <DialogTrigger asChild><Button variant="outline">Print team lanyard sheet</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Fill an Avery 5390 sheet</DialogTitle><DialogDescription>Select up to eight different salespeople. Each gets one lanyard on this sheet, in the order you select them. Existing card links and card status stay unchanged.</DialogDescription></DialogHeader>
      <LanyardTemplatePicker {...(dealershipId ? { dealershipId } : {})} dealershipName={dealershipName} {...(chosen[0] ? { card: chosen[0] } : {})} value={template} onChange={setTemplate} />
      <p role="status" className="text-sm font-medium">{chosen.length} of 8 slots filled{chosen.length === 8 ? " — Sheet full" : ""}</p>
      <fieldset disabled={busy} className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Salespeople</legend>
        {cards.map(card => <label key={card.token} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={selected.includes(card.token)} disabled={!selected.includes(card.token) && chosen.length >= 8}
            onChange={e => setSelected(prev => e.target.checked ? [...prev, card.token] : prev.filter(token => token !== card.token))} />
          <span>{card.display_name}{card.title ? ` — ${card.title}` : ""}</span>
        </label>)}
      </fieldset>
      <ol aria-label="Sheet slots" className="grid grid-cols-2 gap-2 text-xs">
        {Array.from({ length: 8 }, (_, i) => <li key={i} className="min-w-0 rounded border p-2"><span className="font-medium">Slot {i + 1}: </span>{chosen[i]?.display_name ?? "Empty"}</li>)}
      </ol>
      <p className="text-xs text-muted-foreground">Avery 5390: eight cards on US Letter. Print at Actual size / 100%, margins None, headers and footers off. Slots run left to right, top to bottom. Test alignment on plain paper first. You can print a partially filled sheet if needed.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => void print(true)}>Print alignment test (plain paper)</Button>
        <Button disabled={busy || !chosen.length} onClick={() => void print()}>{busy ? "Preparing…" : "Print selected lanyards"}</Button>
        <Button variant="ghost" disabled={busy || !selected.length} onClick={() => setSelected([])}>Clear selection</Button>
      </div>
    </DialogContent>
  </Dialog>;
}