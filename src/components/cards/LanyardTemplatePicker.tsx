import { useEffect, useState } from "react";
import { badgeHtml } from "@/lib/sales/lanyard";
import { dealershipBadge, type DealershipLanyardCard } from "@/lib/cards/lanyard";
import { CLAY_LANYARD_DEALER, lanyardTemplateFields, type DealershipBadgeTemplate } from "@/lib/cards/lanyard-template";
import logo from "@/assets/dealeriq-platform-silver-logo.png.asset.json";

export function LanyardTemplatePicker({ dealershipId, dealershipName, card, value, onChange }: {
  dealershipId?: string; dealershipName: string; card?: DealershipLanyardCard;
  value: DealershipBadgeTemplate; onChange: (value: DealershipBadgeTemplate) => void;
}) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    let current = true;
    setPreview("");
    if (dealershipId === CLAY_LANYARD_DEALER && card) void badgeHtml([{ ...dealershipBadge(card, dealershipName), ...lanyardTemplateFields(value, dealershipId) }], "cr80", logo.url)
      .then(html => { if (current) setPreview(html); }).catch(() => { if (current) setPreview(""); });
    return () => { current = false; };
  }, [card, value, dealershipId, dealershipName]);
  if (dealershipId !== CLAY_LANYARD_DEALER) return null;
  return <div className="space-y-2">
    <label className="block space-y-1 text-sm">Lanyard template<select className="block h-9 w-full rounded-md border bg-background px-2" value={value} onChange={e => onChange(e.target.value as DealershipBadgeTemplate)}>
      <option value="clay-volkswagen">Clay Cooley Volkswagen — blue &amp; navy</option><option value="classic">Classic DealerIQ</option>
    </select></label>
    <p className="text-xs text-muted-foreground">The Volkswagen design matches your supplied lanyard. Each badge uses that salesperson’s existing QR. Printed icons describe the digital card, not automatic texts or a confirmed booking.</p>
    {preview && <iframe title="Lanyard template preview" sandbox="" srcDoc={preview} className="mx-auto h-[330px] w-[210px] max-w-full rounded border bg-background" />}
  </div>;
}
