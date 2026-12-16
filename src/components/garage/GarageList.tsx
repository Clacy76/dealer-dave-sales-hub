import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Car, MessageCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { garageNote, garageRemove } from "@/lib/garage/garage.functions";
import { canReopen, GARAGE_COPY, GARAGE_NOTE_MAX, type GarageCard, type GarageLang } from "@/lib/garage/garage";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const BADGE: Record<GarageCard["state"], string> = { available: "bg-primary/15 text-foreground", sold: "bg-destructive/15 text-destructive", unavailable: "bg-muted text-muted-foreground", removed: "bg-muted text-muted-foreground" };

/** Saved vehicle cards. Notes and removal go through the shopper-only server functions; nothing here reaches the dealership. */
export function GarageList({ cards, lang, showDealer = false, currentToken, onReopenHere }: { cards: GarageCard[]; lang: GarageLang; showDealer?: boolean; currentToken?: string; onReopenHere?: () => void }) {
  return <ul className="space-y-4">{cards.map((c) => <GarageItem key={c.id} card={c} lang={lang} showDealer={showDealer} here={c.token === currentToken} {...(onReopenHere ? { onReopenHere } : {})} />)}</ul>;
}

function GarageItem({ card, lang, showDealer, here, onReopenHere }: { card: GarageCard; lang: GarageLang; showDealer: boolean; here: boolean; onReopenHere?: () => void }) {
  const T = GARAGE_COPY[lang];
  const qc = useQueryClient();
  const noteFn = useServerFn(garageNote), removeFn = useServerFn(garageRemove);
  const [note, setNote] = useState(card.notes), [savedNote, setSavedNote] = useState(card.notes), [status, setStatus] = useState(""), [confirm, setConfirm] = useState(false), [photoFailed, setPhotoFailed] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["garage"] });
  const saveNote = useMutation({ mutationFn: (n: string) => noteFn({ data: { id: card.id, note: n } }), onSuccess: (_r, n) => { setSavedNote(n.trim()); setNote(n.trim()); setStatus(T.noteSaved); void refresh(); }, onError: () => setStatus(T.errNote) });
  const remove = useMutation({ mutationFn: () => removeFn({ data: { id: card.id } }), onSuccess: () => { setConfirm(false); toast.success(T.removed); void refresh(); }, onError: () => { setConfirm(false); setStatus(T.errRemove); } });
  const noteId = `garage-note-${card.id}`;
  return <li className="overflow-hidden rounded-lg border border-border bg-card" lang={lang}>
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 p-3">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md bg-muted">
        {card.photo && !photoFailed ? <img src={card.photo} alt={card.title} loading="lazy" className="h-full w-full object-cover" onError={() => setPhotoFailed(true)} />
          : <div className="text-center text-[11px] text-muted-foreground"><Car className="mx-auto mb-1 size-6" aria-hidden />{T.noPhoto}</div>}
      </div>
      <div className="min-w-0 space-y-1">
        <h3 className="break-words font-display text-base font-bold leading-tight">{card.title}</h3>
        {showDealer && card.dealer && <p className="truncate text-xs text-muted-foreground">{card.dealer}</p>}
        <p className="text-sm font-semibold">{card.price != null ? <>{money(card.price)} <span className="text-xs font-normal text-muted-foreground">{T.price}</span></> : card.state === "available" ? <span className="text-xs font-normal text-muted-foreground">{T.noPrice}</span> : null}</p>
        <p className="text-xs text-muted-foreground">{card.stock ? `${T.stock}: ${card.stock} · ` : ""}{T.savedOn} {new Date(card.savedAt).toLocaleDateString(lang === "es" ? "es-US" : "en-US")}</p>
        <p><span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[card.state]}`}>{T.state[card.state]}</span></p>
      </div>
    </div>
    <div className="space-y-2 border-t border-border p-3">
      <label htmlFor={noteId} className="block text-sm font-medium">{T.notes}</label>
      <Textarea id={noteId} rows={3} maxLength={GARAGE_NOTE_MAX} placeholder={T.notesPh} value={note} onChange={(e) => { setNote(e.target.value); setStatus(""); }} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={saveNote.isPending || note.trim() === savedNote} onClick={() => saveNote.mutate(note)}>{T.saveNote}</Button>
        {canReopen(card.state) && (here && onReopenHere
          ? <Button type="button" size="sm" className="min-h-11" onClick={onReopenHere}><MessageCircle className="size-4" />{T.reopenHere}</Button>
          : <Button asChild size="sm" className="min-h-11" variant={card.state === "available" ? "default" : "outline"}><a href={`/v/${card.token}`}><MessageCircle className="size-4" />{card.state === "available" ? T.reopen : T.view}</a></Button>)}
        <Button type="button" size="sm" variant="ghost" className="min-h-11 text-destructive" onClick={() => setConfirm(true)}><Trash2 className="size-4" />{T.remove}</Button>
      </div>
      {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
    </div>
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent lang={lang}>
        <AlertDialogHeader><AlertDialogTitle>{T.removeTitle(card.title)}</AlertDialogTitle><AlertDialogDescription>{T.removeBody}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>{T.cancel}</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={(e) => { e.preventDefault(); remove.mutate(); }}>{T.removeConfirm}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </li>;
}
