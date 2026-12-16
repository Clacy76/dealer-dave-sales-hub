import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Car, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { garageNote, garageRemove } from "@/lib/garage/garage.functions";
import { askDavePath, canReopen, GARAGE_COPY, GARAGE_DOT, GARAGE_NOTE_MAX, GARAGE_UI, garageMoney, type GarageCard, type GarageLang } from "@/lib/garage/garage";
import { GarageCompare } from "./GarageCompare";


/** Saved vehicle cards and the compare view. Notes and removal go through the shopper-only server functions; nothing here reaches the dealership or D.A.V.E. */
export function GarageList({ cards, lang, showDealer = false, currentToken, onReopenHere, onAsk, newTab = false }: { cards: GarageCard[]; lang: GarageLang; showDealer?: boolean; currentToken?: string; onReopenHere?: () => void; onAsk?: (card: GarageCard) => void; newTab?: boolean }) {
  return <>
    <ul className="space-y-4">{cards.map((c) => <GarageItem key={c.id} card={c} lang={lang} showDealer={showDealer} here={c.token === currentToken} newTab={newTab} {...(onAsk ? { onAsk } : {})} {...(onReopenHere ? { onReopenHere } : {})} />)}</ul>
    <GarageCompare cards={cards} lang={lang} newTab={newTab} {...(currentToken ? { currentToken } : {})} {...(onReopenHere ? { onReopenHere } : {})} />
  </>;
}

function GarageItem({ card, lang, showDealer, here, onReopenHere, onAsk, newTab }: { card: GarageCard; lang: GarageLang; showDealer: boolean; here: boolean; onReopenHere?: () => void; onAsk?: (card: GarageCard) => void; newTab: boolean }) {
  const T = GARAGE_COPY[lang], U = GARAGE_UI[lang];
  const qc = useQueryClient();
  const noteFn = useServerFn(garageNote), removeFn = useServerFn(garageRemove);
  const [note, setNote] = useState(card.notes), [savedNote, setSavedNote] = useState(card.notes), [status, setStatus] = useState(""), [editing, setEditing] = useState(false), [confirm, setConfirm] = useState(false), [photoFailed, setPhotoFailed] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["garage"] });
  const saveNote = useMutation({ mutationFn: (n: string) => noteFn({ data: { id: card.id, note: n } }), onSuccess: (_r, n) => { setSavedNote(n.trim()); setNote(n.trim()); setEditing(false); setStatus(T.noteSaved); void refresh(); }, onError: () => setStatus(T.errNote) });
  const remove = useMutation({ mutationFn: () => removeFn({ data: { id: card.id } }), onSuccess: () => { setConfirm(false); toast.success(T.removed); void refresh(); }, onError: () => { setConfirm(false); setStatus(T.errRemove); } });
  const noteId = `garage-note-${card.id}`;
  const action = "flex min-h-11 items-center border-s border-border px-3 font-semibold text-primary";
  return <li className="overflow-hidden rounded-2xl border border-border bg-card shadow-card" lang={lang}>
    <div className="grid grid-cols-2">
      <div className="relative min-w-0 overflow-hidden bg-muted before:block before:pb-[62.5%] before:content-['']">
        {card.photo && !photoFailed ? <img src={card.photo} alt={card.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={() => setPhotoFailed(true)} />
          : <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-xs text-muted-foreground"><Car className="mb-1 size-7" aria-hidden />{T.noPhoto}</div>}
      </div>
      <div className="relative min-w-0 self-center py-2 ps-4 pe-11">
        <h3 className="break-words font-display text-base font-extrabold leading-tight sm:text-lg">{card.title}</h3>
        {showDealer && card.dealer && <p className="truncate text-xs text-muted-foreground">{card.dealer}</p>}
        {card.price != null ? <p className="mt-1 font-display text-2xl font-extrabold leading-tight text-primary">{garageMoney(card.price)}</p>
          : card.state === "available" ? <p className="mt-1 text-xs text-muted-foreground">{T.noPrice}</p> : null}
        {card.mileage != null && <p className="text-base text-muted-foreground">{U.miles(card.mileage)}</p>}
        <p className="mt-1 flex items-center gap-2 text-sm font-semibold"><span className={`size-2.5 shrink-0 rounded-full ${GARAGE_DOT[card.state]}`} aria-hidden />{T.state[card.state]}</p>
        <button type="button" aria-label={U.removeAria(card.title)} onClick={() => setConfirm(true)} className="absolute end-0 top-0 flex size-11 items-center justify-center text-primary"><Bookmark className="size-6 fill-current" aria-hidden /></button>
      </div>
    </div>
    <div className="m-2 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center rounded-xl bg-secondary text-sm">
      <p className="flex min-w-0 items-center gap-2 px-3 py-2"><Pencil className="size-4 shrink-0" aria-hidden /><span className={`truncate ${savedNote ? "" : "text-muted-foreground"}`}>{savedNote || U.addNote}</span></p>
      {!canReopen(card.state) ? <span />
        : onAsk && card.state === "available" ? <button type="button" className={action} aria-label={U.askDaveAbout(card.title)} onClick={() => onAsk(card)}>{U.askDave}</button>
        : here && onReopenHere ? <button type="button" className={action} aria-label={U.askDaveAbout(card.title)} onClick={onReopenHere}>{U.askDave}</button>
        : <a className={action} aria-label={U.askDaveAbout(card.title)} href={askDavePath(card.token)} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{U.askDave}</a>}
      <button type="button" className={`${action} font-medium`} aria-expanded={editing} aria-controls={`${noteId}-panel`} aria-label={U.editNoteFor(card.title)} onClick={() => { setEditing((x) => !x); setStatus(""); }}>{U.editNote}</button>
    </div>
    {editing && <div id={`${noteId}-panel`} className="space-y-2 px-3 pb-3">
      <label htmlFor={noteId} className="block text-sm font-medium">{T.notes}</label>
      <Textarea id={noteId} rows={3} maxLength={GARAGE_NOTE_MAX} placeholder={T.notesPh} value={note} onChange={(e) => { setNote(e.target.value); setStatus(""); }} />
      <p className="text-xs text-muted-foreground">{U.notePrivate}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" className="min-h-11" disabled={saveNote.isPending || note.trim() === savedNote} onClick={() => saveNote.mutate(note)}>{T.saveNote}</Button>
        <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => { setNote(savedNote); setEditing(false); }}>{T.cancel}</Button>
        <Button type="button" size="sm" variant="ghost" className="min-h-11 text-destructive" onClick={() => setConfirm(true)}><Trash2 className="size-4" />{T.remove}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{card.stock ? `${T.stock}: ${card.stock} · ` : ""}{T.savedOn} {new Date(card.savedAt).toLocaleDateString(lang === "es" ? "es-US" : "en-US")}</p>
    </div>}
    {status && <p role="status" className="px-3 pb-3 text-xs text-muted-foreground">{status}</p>}
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <AlertDialogContent lang={lang} className="garage-light">
        <AlertDialogHeader><AlertDialogTitle>{T.removeTitle(card.title)}</AlertDialogTitle><AlertDialogDescription>{T.removeBody}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>{T.cancel}</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={(e) => { e.preventDefault(); remove.mutate(); }}>{T.removeConfirm}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </li>;
}
