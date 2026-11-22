import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Camera, ImagePlus, Trash2, Sparkles, FileDown, Share2, Mic, Send, Volume2, ShieldAlert, Check, X, ScanLine, History, GitCompare, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDictation } from '@/components/assistant/useDictation';
import { CHECKLIST, DISCLAIMER, ESTIMATE_NOTICE, MAX_PHOTOS, missingAreas, reportText, severityCounts, sortFindings, vehicleLabel, type AreaId, type Inspection } from '@/lib/consumer/inspection';
import { deleteAllInspections, deleteInspection, listInspections, saveInspection } from '@/lib/consumer/inspection-store';
import { assessInspection, inspectionDave } from '@/lib/consumer/inspection.functions';
import { decodeVin, extractSticker } from '@/lib/consumer/shopping.functions';
import { VehicleSpecifications } from './VehicleSpecifications';
import { specificationsMatch } from '@/lib/vehicles/specifications';
import { VinStep } from '@/components/consumer/VinStep';
import type { ShoppingCar } from '@/lib/consumer/shopping';

const blank = (): Inspection => ({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), vehicle: { vin: '', year: '', make: '', model: '', trim: '', mileage: '' }, photos: [], assessment: null, assessedAt: null });
const sevClass = { info: 'bg-muted text-muted-foreground', minor: 'bg-accent text-accent-foreground', moderate: 'bg-warning/20 text-foreground', significant: 'bg-destructive/15 text-destructive' } as const;
const condLabel = { looks_good: 'Looks good in photos', some_concerns: 'Some concerns', notable_concerns: 'Notable concerns', not_assessable: 'Could not assess' } as const;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

async function shrink(file: File, max = 1280, quality = 0.72) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.type) && !file.type.startsWith('image/')) throw new Error('Choose a photo (JPEG, PNG or WebP).');
  if (file.size > 25_000_000) throw new Error('That photo is over 25 MB. Choose a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This photo format could not be opened. Try JPEG or take the photo again.'); });
  const r = Math.min(1, max / Math.max(bitmap.width, bitmap.height)); const c = document.createElement('canvas');
  c.width = Math.round(bitmap.width * r); c.height = Math.round(bitmap.height * r); c.getContext('2d')?.drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close();
  const out = c.toDataURL('image/jpeg', quality); if (out.length > 900_000) return c.toDataURL('image/jpeg', 0.5); return out;
}

export type InspectionStore = { list(): Promise<Inspection[]>; save(i: Inspection): Promise<void>; remove(id: string): Promise<void>; removeAll?: () => Promise<void> };
const deviceStore = (principal: string | null): InspectionStore => ({ list: () => listInspections(principal), save: i => saveInspection(principal, i), remove: id => deleteInspection(principal, id), removeAll: () => deleteAllInspections(principal) });
async function asDataUrl(src: string) { if (src.startsWith('data:')) return src; const b = await (await fetch(src)).blob(); return await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); }); }

/** Shared inspection engine. Consumer default: device-only storage. Dealer: pass a dealership-scoped `store`, `audience="dealer"` and `extra` panels. */
export function InspectCar({ principal, signedIn, cars, store: storeProp, audience = 'consumer', newDraft, extra, autoStart, onListChange }: { principal: string | null; signedIn: boolean; cars: ShoppingCar[]; store?: InspectionStore; audience?: 'consumer' | 'dealer'; newDraft?: () => Inspection; extra?: (cur: Inspection, set: (i: Inspection) => void, save: (i: Inspection) => Promise<void>) => ReactNode; autoStart?: boolean; onListChange?: (l: Inspection[]) => void }) {
  const dealer = audience === 'dealer'; const store = storeProp ?? deviceStore(principal);
  const [list, setList] = useState<Inspection[]>([]), [cur, setCur] = useState<Inspection | null>(null), [view, setView] = useState<'home' | 'edit' | 'report' | 'compare'>('home');
  const [busy, setBusy] = useState(''), [notice, setNotice] = useState(''), [consent, setConsent] = useState(false), [area, setArea] = useState<AreaId>('body'), [pick, setPick] = useState<string[]>([]);
  const [chat, setChat] = useState<{ role: 'You' | 'D.A.I.V.E.'; text: string }[]>([]), [q, setQ] = useState(''), [speak, setSpeak] = useState(false);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), sticker = useRef<HTMLInputElement>(null), who = useRef(principal); who.current = principal;
  const assess = useServerFn(assessInspection), ask = useServerFn(inspectionDave), decode = useServerFn(decodeVin), extract = useServerFn(extractSticker); const sendRef = useRef<(t: string) => void>(() => {}); const dict = useDictation(setQ, { autoStopMs: 1800, onFinal: t => sendRef.current(t) });

  const refresh = () => store.list().then(l => { setList(l); onListChange?.(l); }).catch(e => setNotice(e instanceof Error ? e.message : 'Saved inspections could not be loaded.'));
  useEffect(() => { setCur(null); setView('home'); setChat([]); setPick([]); void refresh(); if (autoStart) start(); return () => { window.speechSynthesis?.cancel(); }; }, [principal]); // eslint-disable-line react-hooks/exhaustive-deps

  async function persist(i: Inspection) { setCur(i); try { await store.save(i); await refresh(); } catch (e) { setNotice(e instanceof Error ? e.message : 'Could not save on this device — storage may be full.'); } }
  function start(from?: ShoppingCar) { const i = newDraft ? newDraft() : blank(); if (from) i.vehicle = { ...i.vehicle, vin: from.vin, year: from.year, make: from.make, model: from.model, trim: from.trim, specifications: from.specifications }; setCur(i); setChat([]); setConsent(false); setNotice(''); setView('edit'); }
  async function addPhotos(files: FileList | null) {
    if (!files?.length || !cur) return; setNotice('');
    const room = MAX_PHOTOS - cur.photos.length; if (room <= 0) { setNotice(`Up to ${MAX_PHOTOS} photos per inspection. Remove one to add another.`); return; }
    setBusy('photos'); const added = [];
    try { for (const f of Array.from(files).slice(0, room)) added.push({ id: crypto.randomUUID(), area, image: await shrink(f), name: f.name }); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Photo could not be added.'); }
    if (files.length > room) setNotice(`Only ${room} more photo(s) fit; the rest were skipped.`);
    if (added.length) { const next = missingAreas([...cur.photos, ...added]); if (next[0]) setArea(next[0]); await persist({ ...cur, photos: [...cur.photos, ...added], assessment: null, assessedAt: null }); }
    setBusy('');
  }
  async function lookupVin() { if (!cur) return; setBusy('vin'); setNotice(''); try { const r = await decode({ data: { vin: cur.vehicle.vin.trim().toUpperCase() } }); if (r.car) setCur({ ...cur, vehicle: { ...cur.vehicle, vin: r.car.vin, year: r.car.year, make: r.car.make, model: r.car.model, trim: r.car.trim } }); else setNotice(r.error ?? 'VIN lookup unavailable.'); } catch { setNotice('Enter a valid 17-character VIN, or type the details.'); } finally { setBusy(''); } }
  async function readSticker(file?: File) {
    if (!file || !cur) return; if (!signedIn) { setNotice('Sign in to read a window sticker with AI, or type the details.'); return; }
    setBusy('sticker'); setNotice('');
    try { const image = await shrink(file, 1800, 0.8); const r = await extract({ data: { image } }); if (r.fields) { const f = r.fields; setCur({ ...cur, vehicle: { ...cur.vehicle, vin: f.vin ?? cur.vehicle.vin, year: f.year ?? cur.vehicle.year, make: f.make ?? cur.vehicle.make, model: f.model ?? cur.vehicle.model, trim: f.trim ?? cur.vehicle.trim } }); setNotice('Sticker read. Check each value against the sticker.'); } else setNotice(r.error ?? 'Sticker reading unavailable.'); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Sticker reading unavailable.'); } finally { setBusy(''); }
  }
  async function analyze() {
    if (!cur) return; if (!signedIn) { setNotice('Sign in to run the AI photo review. Your photos stay saved on this device.'); return; }
    if (!consent) { setNotice('Please agree to send these photos to the AI service first.'); return; }
    setBusy('analyze'); setNotice(''); const actor = principal;
    try {
      await store.save(cur);
      const photos = await Promise.all(cur.photos.map(async p => ({ area: p.area, image: await asDataUrl(p.image) })));
      const r = await assess({ data: { vehicle: cur.vehicle, photos } });
      if (who.current !== actor) return;
      if (r.assessment) { await persist({ ...cur, assessment: r.assessment, assessedAt: new Date().toISOString() }); setView('report'); } else setNotice(r.error ?? 'Review failed.');
    } catch { setNotice('The photo review could not reach the server. Check your connection and try again; photos are saved.'); } finally { setBusy(''); }
  }
  async function remove(id: string) { if (!confirm(dealer ? 'Delete this dealership inspection and its photos?' : 'Delete this inspection and its photos from this device?')) return; try { await store.remove(id); if (cur?.id === id) { setCur(null); setView('home'); } setPick(p => p.filter(x => x !== id)); await refresh(); setNotice('Inspection deleted from this device.'); } catch { setNotice('Delete failed. Try again.'); } }
  async function removeAll() { if (!confirm('Delete ALL inspections and photos saved on this device for this account?')) return; if (!store.removeAll) return; try { await store.removeAll(); setCur(null); setView('home'); setPick([]); await refresh(); setNotice('All inspections deleted from this device.'); } catch { setNotice('Delete failed. Try again.'); } }
  function pdf(i: Inspection) {
    const w = window.open('', '_blank'); if (!w) { setNotice('Allow pop-ups to save the PDF, or use Share.'); return; }
    const a = i.assessment;
    w.document.write(`<!doctype html><html><head><title>${esc(vehicleLabel(i.vehicle))} — Visual inspection</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;color:#111;padding:0 16px}h1{font-size:22px}h2{font-size:16px;margin-top:20px}.d{border:1px solid #c00;padding:10px;font-size:12px}.p{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.p img{width:100%;aspect-ratio:4/3;object-fit:cover}li{margin:4px 0}small{color:#555}</style></head><body>
<h1>Visual inspection — ${esc(vehicleLabel(i.vehicle))}</h1><small>${i.vehicle.vin ? 'VIN ' + esc(i.vehicle.vin) + ' · ' : ''}${i.vehicle.mileage ? esc(i.vehicle.mileage) + ' mi (shopper-entered) · ' : ''}${new Date(i.assessedAt ?? i.createdAt).toLocaleString()} · DealerIQ D.A.I.V.E.</small>
<p class="d">${esc(DISCLAIMER)}</p>${a ? `<h2>Summary</h2><p>${esc(a.summary)}</p><h2>Areas</h2><ul>${a.areas.map(x => `<li><b>${esc(CHECKLIST.find(c => c.id === x.area)!.label)}:</b> ${esc(condLabel[x.condition])} — ${esc(x.note)}</li>`).join('')}</ul><h2>Findings</h2><ul>${sortFindings(a.findings).map(f => `<li><b>${esc(f.title)}</b> (${f.severity}, ${f.confidence} confidence) — ${esc(f.detail)}</li>`).join('') || '<li>No visible issues identified in these photos.</li>'}</ul><h2>Ask a mechanic to check</h2><ul>${a.mechanicChecks.map(m => `<li>${esc(m)}</li>`).join('')}</ul><h2>Limitations</h2><ul>${a.limitations.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p>Not analyzed yet.</p>'}
<p><small>${esc(ESTIMATE_NOTICE)}</small></p><h2>Photos</h2><div class="p">${i.photos.map(p => `<img src="${p.image}" alt="${esc(p.area)}">`).join('')}</div><script>onload=()=>setTimeout(()=>print(),300)</script></body></html>`);
    w.document.close();
  }
  async function share(i: Inspection) { const text = reportText(i); try { if (navigator.share) await navigator.share({ title: `Inspection — ${vehicleLabel(i.vehicle)}`, text }); else { await navigator.clipboard.writeText(text); setNotice('Report copied. You choose who receives it — nothing is sent to a dealership.'); } } catch { /* cancelled */ } }
  sendRef.current = t => void send(t);
  async function send(spoken?: string) {
    const said = (spoken ?? q).trim(); if (!cur?.assessment || !said) return; if (!signedIn) { setNotice('Sign in to ask D.A.I.V.E. about your report.'); return; }
    const text = said; dict.stop?.(); setQ(''); const history = chat.slice(-12); setChat(c => [...c, { role: 'You', text }]); setBusy('ask');
    try { const r = await ask({ data: { vehicle: cur.vehicle, assessment: cur.assessment, question: text, history } }); const reply = r.reply ?? r.error ?? 'No answer.'; setChat(c => [...c, { role: 'D.A.I.V.E.', text: reply }]); if (r.reply && speak && window.speechSynthesis) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(r.reply)); } }
    catch { setChat(c => [...c, { role: 'D.A.I.V.E.', text: 'I could not answer right now. Your report is unchanged.' }]); } finally { setBusy(''); }
  }

  const Notice = notice ? <p role="status" className="mb-4 rounded-md border border-border bg-accent p-3 text-sm">{notice}</p> : null;
  const Disclaimer = <p className="flex gap-2 rounded-md border border-warning/50 bg-warning/10 p-3 text-xs"><ShieldAlert className="size-4 shrink-0 text-warning" />{DISCLAIMER}</p>;

  if (view === 'edit' && cur) {
    const missing = missingAreas(cur.photos); const v = cur.vehicle; const setV = (k: keyof typeof v, val: string) => setCur({ ...cur, vehicle: { ...v, [k]: val } });
    return <div className="space-y-5">{Notice}
      <div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold">Inspect this car</h2><Button variant="ghost" size="sm" onClick={() => { setView('home'); void refresh(); }}><X />Close</Button></div>
      <section className="rounded-md border border-border bg-card p-4"><h3 className="font-semibold">1 · Which car?</h3>
        {cars.length > 0 && !v.make && !v.vin && <div className="mt-2 flex flex-wrap gap-2">{cars.slice(-4).map(c => <Button key={c.id} size="sm" variant="outline" onClick={() => setCur({ ...cur, vehicle: { ...v, vin: c.vin, year: c.year, make: c.make, model: c.model, trim: c.trim, specifications:c.specifications } })}>{[c.year, c.make, c.model].filter(Boolean).join(' ') || c.vin}</Button>)}</div>}
        {!v.make || !v.model ? <div className="mt-3"><VinStep key={cur.id} autoLookup={dealer} signedIn={signedIn} startLabel="Looks right — start photos" initial={v.vin ? { ...v, body: v.body ?? '', engine: v.engine ?? '', vinSource: v.vinSource ?? 'manual', decoded: !!v.vinDecoded, specifications:v.specifications } : undefined}
          onDone={r => { const next = { ...cur, vehicle: { ...v, vin: r.vin, year: r.year, make: r.make, model: r.model, trim: r.trim, body: r.body, engine: r.engine, vinSource: r.vinSource, vinDecoded: r.decoded, specifications: r.specifications } }; void persist(next); setTimeout(() => document.getElementById('inspect-photos')?.scrollIntoView({ behavior: 'smooth' }), 50); }} /></div>
          : <div className="mt-2 space-y-2"><div className="flex items-center justify-between gap-2"><div><p className="font-semibold">{vehicleLabel(v)}</p><p className="text-xs text-muted-foreground">{v.vin ? `VIN ${v.vin}` : 'No VIN'}{v.body ? ` · ${v.body}` : ''}{v.engine ? ` · ${v.engine}` : ''}{v.vinDecoded ? ' · NHTSA decode' : ''}</p></div><Button size="sm" variant="ghost" onClick={() => setCur({ ...cur, vehicle: { ...v, make: '', model: '' } })}>Change</Button></div>
            <Input aria-label="Mileage" placeholder="Mileage (optional)" maxLength={20} value={v.mileage} onChange={e => setV('mileage', e.target.value)} onBlur={() => void persist(cur)} /></div>}
        {v.make && v.model && <VehicleSpecifications report={specificationsMatch(v.specifications,v)?v.specifications:undefined}/>}
      </section>
      <section id="inspect-photos" className="rounded-md border border-border bg-card p-4"><h3 className="font-semibold">2 · Photo checklist <span className="text-sm font-normal text-muted-foreground">({cur.photos.length}/{MAX_PHOTOS})</span></h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{CHECKLIST.map(c => { const n = cur.photos.filter(p => p.area === c.id).length; return <button key={c.id} type="button" onClick={() => setArea(c.id)} aria-pressed={area === c.id} className={`rounded-md border p-3 text-left text-sm transition ${area === c.id ? 'border-primary bg-primary/10' : 'border-border'}`}><span className="flex items-center gap-1 font-semibold">{n > 0 && <Check className="size-4 text-kpi-teal" />}{c.label}</span><span className="block text-xs text-muted-foreground">{c.hint}</span></button>; })}</div>
        <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void addPhotos(e.target.files); e.target.value = ''; }} />
        <input ref={gal} type="file" accept="image/*" multiple className="hidden" onChange={e => { void addPhotos(e.target.files); e.target.value = ''; }} />
        <div className="mt-3 grid grid-cols-2 gap-2"><Button className="h-12" disabled={!!busy || cur.photos.length >= MAX_PHOTOS} onClick={() => cam.current?.click()}><Camera />Take photo</Button><Button className="h-12" variant="outline" disabled={!!busy || cur.photos.length >= MAX_PHOTOS} onClick={() => gal.current?.click()}><ImagePlus />From gallery</Button></div>
        <p className="mt-1 text-xs text-muted-foreground">Adding to: <b>{CHECKLIST.find(c => c.id === area)!.label}</b>{busy === 'photos' ? ' · processing…' : ''}</p>
        {cur.photos.length > 0 && <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">{cur.photos.map(p => <figure key={p.id} className="relative"><img src={p.image} alt={`${p.area} photo`} className="aspect-square w-full rounded object-cover" /><figcaption className="truncate text-[10px] text-muted-foreground">{p.area}</figcaption><button type="button" aria-label="Remove photo" className="absolute right-0.5 top-0.5 rounded bg-background/90 p-0.5" onClick={() => void persist({ ...cur, photos: cur.photos.filter(x => x.id !== p.id), assessment: null, assessedAt: null })}><X className="size-3" /></button></figure>)}</div>}
        {cur.photos.length > 0 && missing.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Not yet photographed: {missing.map(m => CHECKLIST.find(c => c.id === m)!.label).join(', ')}. Missing areas won't be assessed.</p>}
      </section>
      {extra?.(cur, setCur, persist)}
      <section className="space-y-3 rounded-md border border-border bg-card p-4"><h3 className="font-semibold">3 · Review</h3>{Disclaimer}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={e => setConsent(e.target.checked)} />{dealer ? 'Send these dealership photos to DealerIQ\'s AI service for this visual review. Photos stay in your dealership\'s private storage. Avoid photographing people or license plates.' : 'I agree to send these photos to DealerIQ\'s AI service for this review. Photos are not kept on the server and are never shared with a dealership. Avoid photographing people or license plates.'}</label>
        <Button className="h-14 w-full text-base" disabled={!cur.photos.length || !!busy || !consent} onClick={() => void analyze()}><Sparkles />{busy === 'analyze' ? 'Reviewing photos…' : signedIn ? 'Review my photos' : 'Sign in to review photos'}</Button>
        {cur.assessment && <Button variant="outline" className="w-full" onClick={() => setView('report')}>View current report</Button>}
      </section></div>;
  }

  if (view === 'report' && cur?.assessment) {
    const a = cur.assessment, c = severityCounts(a);
    return <div className="space-y-5">{Notice}
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-display text-xl font-bold">{vehicleLabel(cur.vehicle)}</h2><p className="text-xs text-muted-foreground">{cur.photos.length} photos · reviewed {new Date(cur.assessedAt!).toLocaleString()}</p></div>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => pdf(cur)}><FileDown />PDF</Button><Button size="sm" variant="outline" onClick={() => void share(cur)}><Share2 />Share</Button><Button size="sm" variant="outline" onClick={() => setView('edit')}>Edit photos</Button><Button size="sm" variant="ghost" onClick={() => { setView('home'); void refresh(); }}><X />Close</Button></div></div>
      {Disclaimer}
      <VehicleSpecifications report={specificationsMatch(cur.vehicle.specifications,cur.vehicle)?cur.vehicle.specifications:undefined}/>
      {extra?.(cur, setCur, persist)}
      <section className="rounded-md border border-border bg-card p-4"><p>{a.summary}</p><div className="mt-3 flex flex-wrap gap-2 text-xs">{(['significant', 'moderate', 'minor', 'info'] as const).map(s => <span key={s} className={`rounded px-2 py-1 ${sevClass[s]}`}>{c[s]} {s}</span>)}</div></section>
      {a.areas.length > 0 && <section className="grid gap-2 sm:grid-cols-2">{a.areas.map(x => <div key={x.area} className="rounded-md border border-border p-3 text-sm"><b>{CHECKLIST.find(k => k.id === x.area)!.label}</b> · {condLabel[x.condition]}<p className="text-xs text-muted-foreground">{x.note}</p></div>)}</section>}
      <section><h3 className="mb-2 font-semibold">What the photos show</h3>{a.findings.length ? <ul className="space-y-2">{sortFindings(a.findings).map((f, i) => <li key={i} className="flex gap-3 rounded-md border border-border p-3">{f.photoIndex !== null && cur.photos[f.photoIndex] && <img src={cur.photos[f.photoIndex]!.image} alt="" className="size-14 shrink-0 rounded object-cover" />}<div className="min-w-0 text-sm"><p className="font-semibold">{f.title}</p><p className="text-muted-foreground">{f.detail}</p><p className="mt-1 flex gap-2 text-xs"><span className={`rounded px-1.5 ${sevClass[f.severity]}`}>{f.severity}</span><span>{f.confidence} confidence</span></p></div></li>)}</ul> : <p className="text-sm text-muted-foreground">No visible issues were identified in these photos. That does not mean there are none.</p>}</section>
      {a.mechanicChecks.length > 0 && <section><h3 className="mb-2 flex items-center gap-2 font-semibold"><Wrench className="size-4" />Ask a mechanic to check</h3><ul className="list-disc space-y-1 pl-5 text-sm">{a.mechanicChecks.map((m, i) => <li key={i}>{m}</li>)}</ul></section>}
      {a.limitations.length > 0 && <section><h3 className="mb-2 font-semibold">Limitations</h3><ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{a.limitations.map((m, i) => <li key={i}>{m}</li>)}</ul></section>}
      <p className="text-xs text-muted-foreground">{ESTIMATE_NOTICE}</p>
      <section className="rounded-md border border-border bg-card p-4"><div className="flex items-center justify-between"><h3 className="font-semibold">Ask D.A.I.V.E. about this report</h3><Button size="sm" variant={speak ? 'default' : 'ghost'} aria-pressed={speak} onClick={() => { setSpeak(!speak); window.speechSynthesis?.cancel(); }}><Volume2 />Read aloud</Button></div>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">{chat.map((m, i) => <p key={i} className={`whitespace-pre-wrap rounded-md p-2 text-sm ${m.role === 'You' ? 'ml-8 bg-primary/10' : 'mr-8 bg-muted'}`}><b>{m.role === 'D.A.I.V.E.' ? 'D.A.I.V.E.' : 'You'}:</b> {m.text}</p>)}{busy === 'ask' && <p className="text-sm text-muted-foreground">Thinking…</p>}</div>
        <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void send(); }}><Input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. How worried should I be about the tires?" maxLength={1500} />{dict.supported && <Button type="button" size="icon" variant={dict.listening ? 'default' : 'outline'} aria-label={dict.listening ? 'Stop dictation' : 'Speak your question'} onClick={() => dict.listening ? dict.stop?.() : dict.start(q)}><Mic /></Button>}<Button type="submit" size="icon" aria-label="Send" disabled={!q.trim() || busy === 'ask'}><Send /></Button></form>
        {!signedIn && <p className="mt-2 text-xs text-muted-foreground">Sign in to ask follow-up questions.</p>}</section>
      <Button variant="ghost" className="text-destructive" onClick={() => void remove(cur.id)}><Trash2 />Delete this inspection</Button></div>;
  }

  if (view === 'compare') {
    const [a, b] = pick.map(id => list.find(i => i.id === id)).filter(Boolean) as Inspection[];
    if (!a || !b) { setView('home'); return null; }
    return <div className="space-y-4"><div className="flex items-center justify-between"><h2 className="font-display text-xl font-bold">Compare inspections</h2><Button size="sm" variant="ghost" onClick={() => setView('home')}><X />Close</Button></div>{Disclaimer}
      <div className="grid gap-4 sm:grid-cols-2">{[a, b].map(i => { const c = severityCounts(i.assessment); return <article key={i.id} className="min-w-0 rounded-md border border-border bg-card p-4"><h3 className="font-display font-semibold">{vehicleLabel(i.vehicle)}</h3><p className="text-xs text-muted-foreground">{i.vehicle.mileage ? `${i.vehicle.mileage} mi · ` : ''}{i.photos.length} photos</p>
        {i.assessment ? <><p className="mt-2 text-sm">{i.assessment.summary}</p><div className="mt-2 flex flex-wrap gap-1 text-xs">{(['significant', 'moderate', 'minor'] as const).map(s => <span key={s} className={`rounded px-2 py-0.5 ${sevClass[s]}`}>{c[s]} {s}</span>)}</div>
          <ul className="mt-3 space-y-1 text-sm">{CHECKLIST.map(k => { const x = i.assessment!.areas.find(r => r.area === k.id); return <li key={k.id} className="flex justify-between gap-2"><span>{k.label}</span><span className="text-right text-muted-foreground">{x ? condLabel[x.condition] : 'No photo'}</span></li>; })}</ul></> : <p className="mt-2 text-sm text-muted-foreground">Not reviewed yet.</p>}</article>; })}</div>
      <p className="text-xs text-muted-foreground">Comparison reflects only what each set of photos showed. Different photo coverage makes results not directly comparable.</p></div>;
  }

  return <div className="space-y-5">{Notice}
    <section className="rounded-md border border-primary/40 bg-primary/5 p-5"><h2 className="font-display text-xl font-bold">Inspect this car</h2><p className="mt-1 text-sm text-muted-foreground">{dealer ? 'Guided walkaround photos and a careful visual review — saved privately for your dealership.' : 'Walk around with a guided photo checklist and get a careful visual review — saved privately on this device.'}</p>
      <Button className="mt-4 h-14 w-full text-base sm:w-auto" onClick={() => start()}><Camera />Start inspection</Button></section>
    {Disclaimer}
    <section><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><History className="size-4" />Saved inspections ({list.length})</h3><div className="flex gap-2"><Button size="sm" variant="outline" disabled={pick.length !== 2} onClick={() => setView('compare')}><GitCompare />Compare{pick.length ? ` (${pick.length}/2)` : ''}</Button>{list.length > 0 && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void removeAll()}><Trash2 />Delete all</Button>}</div></div>
      {list.length ? <ul className="grid gap-3 sm:grid-cols-2">{list.map(i => { const c = severityCounts(i.assessment); return <li key={i.id} className="flex gap-3 rounded-md border border-border bg-card p-3">{i.photos[0] && <img src={i.photos[0].image} alt="" className="size-16 shrink-0 rounded object-cover" />}<div className="min-w-0 flex-1"><p className="truncate font-semibold">{vehicleLabel(i.vehicle)}</p><p className="text-xs text-muted-foreground">{new Date(i.createdAt).toLocaleDateString()} · {i.photos.length} photos · {i.assessment ? `${c.significant + c.moderate} notable finding(s)` : 'not reviewed'}</p>
        <div className="mt-2 flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => { setCur(i); setChat([]); setConsent(false); setView(i.assessment ? 'report' : 'edit'); }}>Open</Button><Button size="sm" variant={pick.includes(i.id) ? 'default' : 'ghost'} aria-pressed={pick.includes(i.id)} onClick={() => setPick(p => p.includes(i.id) ? p.filter(x => x !== i.id) : [...p, i.id].slice(-2))}>{pick.includes(i.id) ? 'Selected' : 'Select'}</Button><Button size="sm" variant="ghost" aria-label="Delete inspection" onClick={() => void remove(i.id)}><Trash2 /></Button></div></div></li>; })}</ul> : <p className="text-sm text-muted-foreground">No inspections yet.</p>}</section></div>;
}
