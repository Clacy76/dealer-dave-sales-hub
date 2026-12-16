import { useState } from "react";
import { ExternalLink, Mountain, ShieldCheck, UtensilsCrossed, X, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/lib/i18n";
import { EXPLORE_MORE_COPY, EXPLORE_PARTNERS, exploreLanguage, type ExplorePartnerId } from "@/lib/explore-more";

const ICONS = { tablesynq: UtensilsCrossed, harborshield: ShieldCheck, apex: Mountain } as const;
const TILE_TONES: Record<ExplorePartnerId, string> = {
  tablesynq: "border-partner-orange/35 bg-partner-orange/10 hover:bg-partner-orange/20",
  harborshield: "border-partner-teal/35 bg-partner-teal/10 hover:bg-partner-teal/20",
  apex: "border-partner-purple/35 bg-partner-purple/10 hover:bg-partner-purple/20",
};
const ICON_TONES: Record<ExplorePartnerId, string> = {
  tablesynq: "text-partner-orange",
  harborshield: "text-partner-teal",
  apex: "text-partner-purple",
};
const CARD_TONES: Record<ExplorePartnerId, string> = {
  tablesynq: "border-s-partner-orange",
  harborshield: "border-s-partner-teal",
  apex: "border-s-partner-purple",
};

/** Shared, user-opened brand links. The collapsed strip never opens a card or sends data by itself. */
export function ExploreMoreStrip({ language }: { language?: string }) {
  const { lang } = usePrefs();
  const locale = exploreLanguage(language ?? lang);
  const T = EXPLORE_MORE_COPY[locale];
  const [selected, setSelected] = useState<ExplorePartnerId | null>(null);
  const active = EXPLORE_PARTNERS.find((partner) => partner.id === selected);

  return <section aria-labelledby={`explore-more-${locale}`} lang={locale} className="mt-8 border-t border-border pt-5">
    <div className="mb-3 flex items-center gap-2">
      <Compass className="size-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0">
        <h2 id={`explore-more-${locale}`} className="font-display text-sm font-bold">{T.title}</h2>
        <p className="text-xs text-muted-foreground">{T.subtitle}</p>
      </div>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {EXPLORE_PARTNERS.map((partner) => {
        const Icon = ICONS[partner.id];
        const open = selected === partner.id;
        return <button key={partner.id} type="button" aria-expanded={open} aria-label={partner.name}
          onClick={() => setSelected(partner.id)}
          className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-lg border px-2 py-3 text-center transition-colors ${TILE_TONES[partner.id]}`}>
          <Icon className={`size-5 shrink-0 ${ICON_TONES[partner.id]}`} aria-hidden />
          <span className="text-xs font-semibold leading-tight text-foreground sm:text-sm">{partner.name}</span>
        </button>;
      })}
    </div>
    {active && <div id={`explore-benefit-${active.id}`} role="region" aria-label={T.details(active.name)}
      className={`mt-3 rounded-lg border border-border border-s-4 bg-card p-4 ${CARD_TONES[active.id]}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold">{active.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{T.benefits[active.id]}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={T.close(active.name)} onClick={() => setSelected(null)}><X className="size-4" /></Button>
      </div>
      <Button asChild variant="outline" className="mt-3 min-h-11">
        <a href={active.href} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />{T.visit(active.name)}</a>
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">{T.privacy}</p>
    </div>}
  </section>;
}
