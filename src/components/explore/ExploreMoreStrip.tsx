import { useState } from "react";
import { ExternalLink, X, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/lib/i18n";
import { EXPLORE_MORE_COPY, EXPLORE_PARTNERS, exploreLanguage, type ExplorePartnerId } from "@/lib/explore-more";
import tablesynqLogo from "@/assets/explore/tablesynq-gold-logo.jpg.asset.json";
import harborshieldLogo from "@/assets/explore/harborshield-360-logo.webp.asset.json";
import apexLogo from "@/assets/explore/apex-ai-solutions-logo.png.asset.json";

/** Partner-supplied and official marks, stored with the app rather than hot-linked. Tiles stay compact so the strip never overpowers the page. */
const LOGOS = {
  tablesynq: { asset: tablesynqLogo, width: 1154, height: 465, image: "h-12 w-full object-contain sm:h-14", tile: "border-[#c8a34b]/60 bg-[#f1d47b] p-0 hover:bg-[#f7e3a1]" },
  harborshield: { asset: harborshieldLogo, width: 1920, height: 640, image: "h-8 w-full object-contain sm:h-10", tile: "border-partner-teal/35 bg-white p-1.5 hover:bg-slate-50 sm:p-2" },
  apex: { asset: apexLogo, width: 212, height: 207, image: "h-8 w-full object-contain sm:h-10", tile: "border-partner-purple/35 bg-white p-1.5 hover:bg-slate-50 sm:p-2" },
} as const;
const CARD_TONES: Record<ExplorePartnerId, string> = {
  tablesynq: "border-s-partner-orange",
  harborshield: "border-s-partner-teal",
  apex: "border-s-partner-purple",
};

/** Shared, user-opened brand links. The collapsed strip never opens a card or sends data by itself. */
export function ExploreMoreStrip({ language, prominent = false }: { language?: string; prominent?: boolean }) {
  const { lang } = usePrefs();
  const locale = exploreLanguage(language ?? lang);
  const T = EXPLORE_MORE_COPY[locale];
  const [selected, setSelected] = useState<ExplorePartnerId | null>(null);
  const active = EXPLORE_PARTNERS.find((partner) => partner.id === selected);

  return <section aria-labelledby={`explore-more-${locale}`} lang={locale} className={prominent ? "mt-7" : "mt-8 border-t border-border pt-5"}>
    {prominent ? <h2 id={`explore-more-${locale}`} className="mb-3 px-1 font-display text-2xl font-extrabold">{T.garageTitle}</h2>
      : <div className="mb-3 flex items-center gap-2">
        <Compass className="size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h2 id={`explore-more-${locale}`} className="font-display text-sm font-bold">{T.title}</h2>
          <p className="text-xs text-muted-foreground">{T.subtitle}</p>
        </div>
      </div>}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-1.5">
      {EXPLORE_PARTNERS.map((partner) => {
        const logo = LOGOS[partner.id];
        const open = selected === partner.id;
        return <button key={partner.id} type="button" aria-expanded={open} aria-label={partner.name}
          onClick={() => setSelected(partner.id)}
          className={`flex min-h-12 min-w-0 items-center justify-center overflow-hidden border transition-colors sm:min-h-14 ${prominent ? "rounded-2xl" : "rounded-lg"} ${logo.tile}`}>
          <img src={logo.asset.url} alt="" width={logo.width} height={logo.height} loading="lazy" decoding="async" className={logo.image} />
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
