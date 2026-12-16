import { useState } from "react";
import { Car } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { askDavePath, canReopen, comparePair, GARAGE_COPY, GARAGE_DOT, GARAGE_UI, garageMoney, toggleCompare, type GarageCard, type GarageLang } from "@/lib/garage/garage";

/**
 * Side-by-side comparison of two saved cars. With more than two saved, the shopper picks exactly two first.
 * Private notes are shown to the shopper only; Ask DAVE opens the car's own page and carries nothing but its public link code.
 */
export function GarageCompare({ cards, lang, currentToken, onReopenHere, newTab = false }: { cards: GarageCard[]; lang: GarageLang; currentToken?: string; onReopenHere?: () => void; newTab?: boolean }) {
  const T = GARAGE_COPY[lang], U = GARAGE_UI[lang];
  const [open, setOpen] = useState(false), [chosen, setChosen] = useState<string[]>([]), [picking, setPicking] = useState(false);
  if (cards.length < 2) return null;
  const both = cards.length === 2;
  const live = chosen.filter((id) => cards.some((c) => c.id === id));
  const pair = comparePair(cards, live);
  const showPicker = !both && (picking || !pair);
  return <>
    <Button type="button" className="mt-4 min-h-14 w-full rounded-xl font-display text-lg font-bold" onClick={() => { setPicking(!both); setOpen(true); }}>{both ? U.compareBoth : U.compare}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent lang={lang} className="garage-light max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="text-left"><DialogTitle className="font-display text-xl font-extrabold">{showPicker ? U.chooseTwo : U.compare}</DialogTitle>
          <DialogDescription>{showPicker ? U.chosen(live.length) : U.notePrivate}</DialogDescription></DialogHeader>
        {showPicker ? <div className="space-y-3">
          <ul className="space-y-2">{cards.map((c) => {
            const on = live.includes(c.id), id = `garage-compare-${c.id}`;
            return <li key={c.id}><label htmlFor={id} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 ${on ? "border-primary bg-secondary" : "border-border"} ${!on && live.length >= 2 ? "opacity-60" : ""}`}>
              <Checkbox id={id} checked={on} disabled={!on && live.length >= 2} onCheckedChange={() => setChosen(toggleCompare(live, c.id))} />
              <span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span><span className="block truncate text-xs text-muted-foreground">{[c.price != null ? garageMoney(c.price) : null, T.state[c.state], c.dealer].filter(Boolean).join(" · ")}</span></span>
            </label></li>;
          })}</ul>
          <Button type="button" className="min-h-12 w-full" disabled={!pair} onClick={() => setPicking(false)}>{U.showCompare}</Button>
        </div> : pair && <>
          <div className="grid grid-cols-2 gap-3">{pair.map((c) => <CompareColumn key={c.id} card={c} lang={lang} newTab={newTab} here={c.token === currentToken} {...(onReopenHere ? { onReopenHere: () => { setOpen(false); onReopenHere(); } } : {})} />)}</div>
          {!both && <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setPicking(true)}>{U.change}</Button>}
        </>}
      </DialogContent>
    </Dialog>
  </>;
}

function CompareColumn({ card, lang, here, onReopenHere, newTab }: { card: GarageCard; lang: GarageLang; here: boolean; onReopenHere?: () => void; newTab: boolean }) {
  const T = GARAGE_COPY[lang], U = GARAGE_UI[lang];
  const [photoFailed, setPhotoFailed] = useState(false);
  const row = "border-t border-border py-2";
  const label = "text-xs font-medium uppercase tracking-wide text-muted-foreground";
  return <article aria-label={card.title} className="flex min-w-0 flex-col">
    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-muted">
      {card.photo && !photoFailed ? <img src={card.photo} alt={card.title} className="h-full w-full object-cover" onError={() => setPhotoFailed(true)} />
        : <div className="text-center text-xs text-muted-foreground"><Car className="mx-auto mb-1 size-7" aria-hidden />{T.noPhoto}</div>}
    </div>
    <h3 className="mt-2 min-h-10 break-words font-display text-base font-extrabold leading-tight">{card.title}</h3>
    <dl className="mt-1 flex-1 text-sm">
      <div className={row}><dt className={label}>{U.price}</dt><dd className={card.price != null ? "font-display text-xl font-extrabold text-primary" : "text-muted-foreground"}>{card.price != null ? garageMoney(card.price) : U.unknown}</dd></div>
      <div className={row}><dt className={label}>{U.mileage}</dt><dd className={card.mileage != null ? "font-semibold" : "text-muted-foreground"}>{card.mileage != null ? U.miles(card.mileage) : U.unknown}</dd></div>
      <div className={row}><dt className={label}>{U.availability}</dt><dd className="flex items-center gap-2 font-semibold"><span className={`size-2.5 shrink-0 rounded-full ${GARAGE_DOT[card.state]}`} aria-hidden />{T.state[card.state]}</dd></div>
      <div className={row}><dt className={label}>{U.note}</dt><dd className={`whitespace-pre-wrap break-words ${card.notes ? "" : "text-muted-foreground"}`}>{card.notes || U.noNote}</dd></div>
    </dl>
    {canReopen(card.state) && (here && onReopenHere
      ? <Button type="button" className="mt-2 min-h-11 w-full" aria-label={U.askDaveAbout(card.title)} onClick={onReopenHere}>{U.askDave}</Button>
      : <Button asChild className="mt-2 min-h-11 w-full"><a href={askDavePath(card.token)} aria-label={U.askDaveAbout(card.title)} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{U.askDave}</a></Button>)}
  </article>;
}
