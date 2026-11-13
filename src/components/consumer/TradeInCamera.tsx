import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AlertTriangle, ArrowRight, Camera, Check, ChevronLeft, ChevronRight, ImagePlus, Loader2, RotateCcw, Send, Share2, SkipForward, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { decodeVin } from '@/lib/consumer/shopping.functions';
import { checkTradeShot, readVinPhoto, tradeConditionNotes } from '@/lib/consumer/trade-in.functions';
import { deleteTrade, listTrades, saveTrade } from '@/lib/consumer/trade-in-store';
import { consentText, emptyDraft, followUpsFor, judgeQuality, MAX_PER_MULTI, MAX_TRADE_PHOTOS, measureGray, migrateDraft, missingChecklist, MULTI_SHOTS, packetText, progress, readinessIssues, ROUTE, shotLabel, SKIP_REASONS, staffConsentText, TRADE_DISCLAIMER, TRADE_SHOTS, VIN_RE, type PhotoQuality, type ShotId, type TradeDraft, type TradePhoto } from '@/lib/consumer/trade-in';

async function shrink(file: File, max = 1280, quality = 0.72) {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo.');
  if (file.size > 25_000_000) throw new Error('That photo is over 25 MB.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This photo format could not be opened. Take the photo again or choose a JPEG.'); });
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r); c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const out = c.toDataURL('image/jpeg', quality); return out.length > 900_000 ? c.toDataURL('image/jpeg', 0.5) : out;
}
async function smaller(dataUrl: string) { const b = await (await fetch(dataUrl)).blob(); return shrink(new File([b], 'p.jpg', { type: 'image/jpeg' }), 900, 0.6); }

/** On-device quality check: sharpness (Laplacian variance) and brightness on a 256px grayscale copy. */
async function measure(dataUrl: string): Promise<PhotoQuality> {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const r = 256 / Math.max(img.naturalWidth, img.naturalHeight), w = Math.max(8, Math.round(img.naturalWidth * r)), h = Math.max(8, Math.round(img.naturalHeight * r));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); if (!ctx) return judgeQuality({ sharpness: 999, brightness: 128, width: img.naturalWidth, height: img.naturalHeight });
  ctx.drawImage(img, 0, 0, w, h); const px = ctx.getImageData(0, 0, w, h).data; const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!;
  return judgeQuality({ ...measureGray(g, w, h), width: img.naturalWidth, height: img.naturalHeight });
}

/** Top-down walkaround diagram: car outline, where to stand (dot) and which way to point the camera (arrow). */
function TopView({ shot }: { shot: (typeof TRADE_SHOTS)[number] }) {
  const [x, y] = shot.pos, rad = (shot.aim - 90) * Math.PI / 180, ax = x + Math.cos(rad) * 14, ay = y + Math.sin(rad) * 14;
  const hot = shot.id.startsWith('tire') ? { rf: [65, 28], rr: [65, 72], lr: [35, 72], lf: [35, 28] }[shot.id.slice(5) as 'rf'] : null;
  return <svg viewBox="-4 -6 108 112" className="h-44 w-36 shrink-0 rounded-md border border-border bg-muted text-muted-foreground" role="img" aria-label={`Stand at the marked spot and aim the camera as the arrow shows for: ${shot.label}`}>
    <text x="50" y="-1" textAnchor="middle" fontSize="6" fill="currentColor">FRONT</text>
    <rect x="35" y="15" width="30" height="70" rx="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <rect x="38" y="30" width="24" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1" /><rect x="38" y="62" width="24" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1" />
    {[[35, 28], [65, 28], [35, 72], [65, 72]].map(([cx, cy]) => <rect key={`${cx}${cy}`} x={cx! - 3} y={cy! - 6} width="6" height="12" rx="1.5" fill="currentColor" opacity=".5" />)}
    {hot && <circle cx={hot[0]} cy={hot[1]} r="9" fill="none" className="stroke-warning" strokeWidth="2" />}
    {shot.area === 'interior' && <rect x="38" y="30" width="24" height="42" rx="3" className="fill-primary/20" />}
    <line x1={x} y1={y} x2={ax} y2={ay} className="stroke-primary" strokeWidth="2.5" markerEnd="url(#tv-arrow)" />
    <circle cx={x} cy={y} r="4.5" className="fill-primary" />
    <defs><marker id="tv-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className="fill-primary" /></marker></defs>
  </svg>;
}

type Step = 'vehicle' | 'photos' | 'answers' | 'review';
const STEPS: { id: Step; label: string }[] = [{ id: 'vehicle', label: 'Vehicle' }, { id: 'photos', label: 'Photos' }, { id: 'answers', label: 'Your answers' }, { id: 'review', label: 'Review & share' }];

export function TradeInCamera({ principal, user }: { principal: string | null; user: { id: string; email?: string | null } | null }) {
  const [list, setList] = useState<TradeDraft[]>([]), [d, setD] = useState<TradeDraft | null>(null), [step, setStep] = useState<Step>('vehicle');
  const [shotIdx, setShotIdx] = useState(0), [busy, setBusy] = useState(''), [notice, setNotice] = useState(''), [skipReason, setSkipReason] = useState('');
  const [privacyOk, setPrivacyOk] = useState(false), [dealers, setDealers] = useState<{ id: string; name: string }[]>([]), [dealerId, setDealerId] = useState('');
  const [contact, setContact] = useState({ name: '', phone: '', email: user?.email ?? '' }), [consent, setConsent] = useState(false);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), vinCam = useRef<HTMLInputElement>(null);
  const notes = useServerFn(tradeConditionNotes), readVin = useServerFn(readVinPhoto), decode = useServerFn(decodeVin);

  useEffect(() => { listTrades(principal).then(setList).catch(e => setNotice(e.message)); setD(null); }, [principal]);
  useEffect(() => { if (!user) return; void supabase.rpc('trade_in_dealers').then(({ data }) => setDealers(data ?? [])); }, [user]);
  // Autosave the draft on this device.
  useEffect(() => { if (!d) return; const t = setTimeout(() => { saveTrade(principal, d).then(() => listTrades(principal).then(setList)).catch(() => setNotice('This device is out of storage — your latest change was not saved.')); }, 400); return () => clearTimeout(t); }, [d, principal]);

  const upd = (f: (x: TradeDraft) => TradeDraft) => setD(x => x ? { ...f(x), updatedAt: new Date().toISOString() } : x);
  const shot = TRADE_SHOTS[shotIdx]!;
  const shotPhotos = useMemo(() => d?.photos.filter(p => p.shot === shot.id) ?? [], [d, shot.id]);
  const prog = d ? progress(d) : { done: 0, total: 1, pct: 0 };

  async function addPhoto(file: File | undefined) {
    if (!file || !d) return; setNotice('');
    try {
      const image = await shrink(file); const multi = MULTI_SHOTS.includes(shot.id);
      if (d.photos.length >= MAX_TRADE_PHOTOS && !shotPhotos.length) { setNotice(`You can add up to ${MAX_TRADE_PHOTOS} photos.`); return; }
      if (multi && shotPhotos.length >= MAX_PER_MULTI) { setNotice(`Up to ${MAX_PER_MULTI} photos for this step.`); return; }
      upd(x => { const skipped = { ...x.skipped }; delete skipped[shot.id]; const keep = multi ? x.photos : x.photos.filter(p => p.shot !== shot.id); return { ...x, skipped, notes: null, photos: [...keep, { id: crypto.randomUUID(), shot: shot.id, image, takenAt: new Date().toISOString() }] }; });
      if (!multi && shotIdx < TRADE_SHOTS.length - 1) setTimeout(() => setShotIdx(i => i + 1), 500);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Photo failed.'); }
  }
  function skip() { if (!skipReason) { setNotice('Choose why you are skipping this shot.'); return; } upd(x => ({ ...x, skipped: { ...x.skipped, [shot.id]: skipReason } })); setSkipReason(''); if (shotIdx < TRADE_SHOTS.length - 1) setShotIdx(i => i + 1); }

  async function scanVin(file: File | undefined) {
    if (!file || !d) return; if (!user) { setNotice('Sign in to read the VIN from a photo, or type it.'); return; }
    setBusy('vin'); try { const r = await readVin({ data: { image: await shrink(file, 1600, 0.85) } }); if (r.vin) { upd(x => ({ ...x, vehicle: { ...x.vehicle, vin: r.vin! } })); setNotice(`Read VIN ${r.vin}. Check every character against the plate.`); } else setNotice(r.error ?? 'No VIN was clearly readable. Type it in.'); } finally { setBusy(''); }
  }
  async function decodeIt() {
    if (!d || !VIN_RE.test(d.vehicle.vin)) { setNotice('Enter a full 17-character VIN first.'); return; }
    setBusy('decode'); try { const r = await decode({ data: { vin: d.vehicle.vin } }); if (r.car) { const c = r.car; upd(x => ({ ...x, vehicle: { ...x.vehicle, year: c.year || x.vehicle.year, make: c.make || x.vehicle.make, model: c.model || x.vehicle.model, trim: c.trim || x.vehicle.trim } })); setNotice('Filled in from the VIN. Correct anything that does not match your vehicle.'); } else setNotice(r.error ?? 'Lookup failed.'); } finally { setBusy(''); }
  }
  async function runNotes() {
    if (!d || !user) { setNotice('Sign in to get AI condition notes.'); return; }
    setBusy('notes'); try {
      const pick = [...d.photos].sort((a, b) => TRADE_SHOTS.findIndex(s => s.id === a.shot) - TRADE_SHOTS.findIndex(s => s.id === b.shot)).slice(0, 14);
      const photos = await Promise.all(pick.map(async p => ({ shot: p.shot, image: await smaller(p.image) })));
      const r = await notes({ data: { vehicle: { ...d.vehicle }, photos } });
      if (r.notes) upd(x => ({ ...x, notes: r.notes })); else setNotice(r.error ?? 'Notes failed.');
    } catch { setNotice('Condition notes could not be generated. Try again with fewer photos.'); } finally { setBusy(''); }
  }
  async function shareMyself() { if (!d) return; const text = packetText(d); try { if (navigator.share) await navigator.share({ title: 'My trade-in', text }); else { await navigator.clipboard.writeText(text); setNotice('Packet summary copied. Photos stay on this device — attach the ones you choose.'); } } catch { /* cancelled */ } }

  async function sendToDealer() {
    if (!d || !user) return; const dealer = dealers.find(x => x.id === dealerId);
    if (!dealer) { setNotice('Choose a participating dealership.'); return; }
    if (!consent) { setNotice('Tick the consent box to share with the dealership.'); return; }
    if (!contact.name.trim() || (!contact.phone.trim() && !contact.email.trim())) { setNotice('Add your name and a phone or email so the appraisal team can reach you.'); return; }
    setBusy('send'); setNotice('');
    try {
      const paths: string[] = []; const counts: Record<string, number> = {};
      for (const p of d.photos) {
        counts[p.shot] = (counts[p.shot] ?? 0) + 1; const path = `${dealer.id}/${user.id}/${d.id}/${p.shot}-${counts[p.shot]}.jpg`;
        const blob = await (await fetch(p.image)).blob();
        const { error } = await supabase.storage.from('trade-in-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
        if (error && !/exist|duplicate/i.test(error.message)) throw new Error('Photo upload failed. Check your connection and try again — nothing was sent yet.');
        paths.push(path);
      }
      const shots = TRADE_SHOTS.map(s => ({ shot: s.id, photos: d.photos.filter(p => p.shot === s.id).length, skipped: d.skipped[s.id] ?? null }));
      const { error } = await supabase.rpc('submit_trade_in', { _d: dealer.id, _submission: d.id, _contact: contact, _vehicle: d.vehicle, _disclosures: d.disclosures, _notes: d.notes as never, _shots: shots as never, _photos: paths, _consent_text: consentText(dealer.name) });
      if (error) throw new Error(error.message);
      upd(x => ({ ...x, sharedWith: { dealershipId: dealer.id, name: dealer.name, at: new Date().toISOString() } }));
      setNotice(`Sent to ${dealer.name}'s appraisal team. They will contact you. This is not an offer — they must see the vehicle to value it.`);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Sending failed.'); } finally { setBusy(''); }
  }

  if (!d) return <section className="space-y-5">
    <div><h2 className="font-display text-xl font-bold">Photograph My Trade</h2><p className="mt-1 text-sm text-muted-foreground">A guided, step-by-step photo set an appraiser can use. About 10 minutes. Saved on this phone until you choose to share it.</p></div>
    <label className="flex items-start gap-3 rounded-md border border-border p-3 text-sm"><input type="checkbox" className="mt-1" checked={privacyOk} onChange={e => setPrivacyOk(e.target.checked)} /><span>I understand photos and answers are stored on this device for my account. Nothing is sent to any dealership unless I pick one and agree on the last step. Avoid photographing people, documents or license plates you don't want shared.</span></label>
    <Button className="h-14 w-full text-base" disabled={!privacyOk} onClick={() => { const n = emptyDraft(crypto.randomUUID(), new Date().toISOString()); setD(n); setStep('vehicle'); setShotIdx(0); }}><Camera className="size-5" />Start a trade-in photo set</Button>
    {list.length > 0 && <div><h3 className="mb-2 font-semibold">Saved trade-ins</h3><ul className="divide-y divide-border border-y border-border">{list.map(t => { const p = progress(t); return <li key={t.id} className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1"><p className="truncate font-medium">{[t.vehicle.year, t.vehicle.make, t.vehicle.model].filter(Boolean).join(' ') || 'Untitled trade'}</p><p className="text-xs text-muted-foreground">{t.photos.length} photos · {p.pct}% of checklist{t.sharedWith ? ` · Sent to ${t.sharedWith.name}` : ' · Private'}</p></div>
      <Button size="sm" onClick={() => { setD(t); setStep(t.sharedWith ? 'review' : 'photos'); setPrivacyOk(true); }}>{t.sharedWith ? 'Open' : 'Resume'}</Button>
      <Button size="icon" variant="ghost" aria-label="Delete trade-in" onClick={async () => { if (!window.confirm('Delete this trade-in from this device? Copies already sent to a dealership are not affected — ask them to delete it.')) return; await deleteTrade(principal, t.id); setList(await listTrades(principal)); }}><Trash2 className="size-4" /></Button></li>; })}</ul></div>}
    {notice && <p role="status" className="rounded-md border border-border bg-accent p-3 text-sm">{notice}</p>}
  </section>;

  const issues = readinessIssues(d), v = d.vehicle, x = d.disclosures, locked = !!d.sharedWith;
  const setV = (k: keyof TradeDraft['vehicle'], val: string) => upd(t => ({ ...t, vehicle: { ...t.vehicle, [k]: val } }));
  const setX = <K extends keyof TradeDraft['disclosures']>(k: K, val: TradeDraft['disclosures'][K]) => upd(t => ({ ...t, disclosures: { ...t.disclosures, [k]: val } }));
  const sel = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

  return <section className="space-y-5">
    <div className="flex items-center justify-between gap-2"><Button variant="ghost" size="sm" onClick={() => setD(null)}><ChevronLeft />My trade-ins</Button><span className="text-xs text-muted-foreground">Saved on this device</span></div>
    <ol className="grid grid-cols-4 gap-1 text-center text-xs">{STEPS.map((s, i) => <li key={s.id}><button type="button" onClick={() => setStep(s.id)} className={`w-full border-b-2 pb-2 ${step === s.id ? 'border-primary font-semibold text-foreground' : 'border-border text-muted-foreground'}`}>{i + 1}. {s.label}</button></li>)}</ol>
    <div><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Photo checklist</span><span>{prog.done}/{prog.total} required · {d.photos.length} photos</span></div><Progress value={prog.pct} aria-label="Checklist progress" /></div>
    {notice && <p role="status" className="rounded-md border border-border bg-accent p-3 text-sm">{notice}</p>}
    {locked && <p className="rounded-md border border-border p-3 text-sm">Sent to {d.sharedWith!.name} on {new Date(d.sharedWith!.at).toLocaleString()}. Changes here stay on your device.</p>}

    {step === 'vehicle' && <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => vinCam.current?.click()} disabled={busy === 'vin'}>{busy === 'vin' ? <Loader2 className="animate-spin" /> : <Camera />}Scan VIN plate</Button><Button variant="outline" onClick={() => void decodeIt()} disabled={busy === 'decode'}>Fill from VIN</Button></div>
      <input ref={vinCam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void scanVin(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm">VIN (check every character)<Input value={v.vin} maxLength={17} autoCapitalize="characters" onChange={e => setV('vin', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
        {(['year', 'make', 'model', 'trim', 'mileage', 'color'] as const).map(k => <label key={k} className="text-sm">{{ year: 'Year', make: 'Make', model: 'Model', trim: 'Trim', mileage: 'Mileage', color: 'Color' }[k]}<Input value={v[k]} inputMode={k === 'year' || k === 'mileage' ? 'numeric' : undefined} maxLength={k === 'year' ? 4 : 60} onChange={e => setV(k, k === 'mileage' ? e.target.value.replace(/[^0-9]/g, '') : e.target.value)} /></label>)}
      </div>
      <Button className="w-full" onClick={() => setStep('photos')}>Next: photos<ChevronRight /></Button>
    </div>}

    {step === 'photos' && <div className="space-y-4">
      <div className="flex gap-3 rounded-md border border-border p-3"><Framing shot={shot.id} /><div className="min-w-0"><p className="text-xs text-muted-foreground">Shot {shotIdx + 1} of {TRADE_SHOTS.length}{shot.required ? '' : ' · optional'}</p><h3 className="font-semibold">{shot.label}</h3><p className="text-sm text-muted-foreground">{shot.tip}</p></div></div>
      {shotPhotos.length > 0 ? <div className="grid grid-cols-2 gap-2">{shotPhotos.map(p => <div key={p.id} className="relative"><img src={p.image} alt={shot.label} className="aspect-[4/3] w-full rounded-md object-cover" /><Button size="sm" variant="secondary" className="absolute bottom-2 right-2" onClick={() => upd(t => ({ ...t, notes: null, photos: t.photos.filter(q => q.id !== p.id) }))}><RotateCcw className="size-4" />Retake</Button></div>)}</div>
        : d.skipped[shot.id] ? <p className="rounded-md bg-muted p-3 text-sm">Skipped: {d.skipped[shot.id]}</p> : null}
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gal} type="file" accept="image/*" className="hidden" onChange={e => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="grid grid-cols-2 gap-2"><Button className="h-12" onClick={() => cam.current?.click()} disabled={locked}><Camera />Take photo</Button><Button className="h-12" variant="outline" onClick={() => gal.current?.click()} disabled={locked}><ImagePlus />From gallery</Button></div>
      {shot.required && !shotPhotos.length && !locked && <div className="flex gap-2"><select className={sel + ' mt-0 flex-1'} value={skipReason} onChange={e => setSkipReason(e.target.value)} aria-label="Reason for skipping"><option value="">Skip this shot — choose a reason</option>{SKIP_REASONS.map(r => <option key={r}>{r}</option>)}</select><Button variant="outline" onClick={skip}><SkipForward />Skip</Button></div>}
      <div className="flex justify-between"><Button variant="ghost" disabled={shotIdx === 0} onClick={() => setShotIdx(i => i - 1)}><ChevronLeft />Back</Button>{shotIdx < TRADE_SHOTS.length - 1 ? <Button variant="ghost" onClick={() => setShotIdx(i => i + 1)}>Next shot<ChevronRight /></Button> : <Button onClick={() => setStep('answers')}>Next: your answers<ChevronRight /></Button>}</div>
      <div className="flex flex-wrap gap-1">{TRADE_SHOTS.map((s, i) => { const has = d.photos.some(p => p.shot === s.id), sk = !!d.skipped[s.id]; return <button key={s.id} type="button" onClick={() => setShotIdx(i)} className={`rounded px-2 py-1 text-xs ${i === shotIdx ? 'ring-2 ring-primary' : ''} ${has ? 'bg-primary text-primary-foreground' : sk ? 'bg-muted text-muted-foreground line-through' : 'border border-border'}`}>{s.label}</button>; })}</div>
    </div>}

    {step === 'answers' && <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Everything here is self-reported. Answer what you know; "not sure" is fine.</p>
      <label className="block text-sm">How many keys?<select className={sel} value={x.keys} onChange={e => setX('keys', e.target.value as never)}><option value="">Choose</option><option value="1">1</option><option value="2+">2 or more</option></select></label>
      <label className="block text-sm">Title / loan status<select className={sel} value={x.title} onChange={e => setX('title', e.target.value as never)}><option value="">Choose</option><option value="in_hand">Paid off, title in hand</option><option value="lien">Still financed (lien)</option><option value="lease">Leased</option><option value="unknown">Not sure</option></select></label>
      {(x.title === 'lien' || x.title === 'lease') && <div className="grid grid-cols-2 gap-3"><label className="text-sm">Lender (optional)<Input value={x.lender} maxLength={80} onChange={e => setX('lender', e.target.value)} /></label><label className="text-sm">Payoff estimate (optional)<Input value={x.payoff} inputMode="numeric" maxLength={12} onChange={e => setX('payoff', e.target.value.replace(/[^0-9.,]/g, ''))} /></label><p className="col-span-2 text-xs text-muted-foreground">Your estimate only; the dealership confirms the actual payoff with your lender.</p></div>}
      <label className="block text-sm">Any accidents or body repairs?<select className={sel} value={x.accidents} onChange={e => setX('accidents', e.target.value as never)}><option value="">Choose</option><option value="none">None that I know of</option><option value="yes">Yes</option><option value="unknown">Not sure</option></select></label>
      {x.accidents === 'yes' && <label className="block text-sm">What happened?<Input value={x.accidentDetail} maxLength={300} onChange={e => setX('accidentDetail', e.target.value)} /></label>}
      <label className="block text-sm">Warning lights on now?<Input value={x.warningLights} maxLength={200} placeholder="e.g. none, check engine" onChange={e => setX('warningLights', e.target.value)} /></label>
      <label className="block text-sm">Known mechanical or other issues<Input value={x.mechanical} maxLength={500} onChange={e => setX('mechanical', e.target.value)} /></label>
      <label className="block text-sm">Modifications / aftermarket parts<Input value={x.modifications} maxLength={300} onChange={e => setX('modifications', e.target.value)} /></label>
      <label className="block text-sm">Smoked in?<select className={sel} value={x.smoked} onChange={e => setX('smoked', e.target.value as never)}><option value="">Prefer not to say</option><option value="no">No</option><option value="yes">Yes</option></select></label>
      <Button className="w-full" onClick={() => setStep('review')}>Next: review<ChevronRight /></Button>
    </div>}

    {step === 'review' && <div className="space-y-4">
      <p className="rounded-md border border-warning bg-warning/10 p-3 text-sm">{TRADE_DISCLAIMER}</p>
      <div className="rounded-md border border-border p-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">AI visible-condition notes</h3><Button size="sm" variant="outline" onClick={() => void runNotes()} disabled={!!busy || !d.photos.length || locked}>{busy === 'notes' ? <Loader2 className="animate-spin" /> : <Sparkles />}{d.notes ? 'Redo' : 'Generate'}</Button></div>
        {d.notes ? <div className="mt-2 space-y-2 text-sm"><p>{d.notes.summary}</p>{d.notes.odometerReading && <p>Odometer as read from photo: {d.notes.odometerReading}</p>}{d.notes.warningLightsVisible.length > 0 && <p>Warning lights visible: {d.notes.warningLightsVisible.join(', ')}</p>}{d.notes.visibleDamage.length > 0 && <ul className="list-disc pl-5">{d.notes.visibleDamage.map((m, i) => <li key={i}>{TRADE_SHOTS.find(s => s.id === m.shot)?.label}: {m.description}</li>)}</ul>}{d.notes.limitations.length > 0 && <p className="text-xs text-muted-foreground">Limits: {d.notes.limitations.join(' ')}</p>}<p className="text-xs text-muted-foreground">Describes only what is visible. Not a valuation or mechanical diagnosis.</p></div>
          : <p className="mt-1 text-sm text-muted-foreground">Optional. Describes visible condition only (up to 14 photos are reviewed).</p>}</div>
      {issues.length > 0 && <ul className="list-disc space-y-1 rounded-md border border-border p-3 pl-8 text-sm">{issues.map(i => <li key={i}>{i}</li>)}</ul>}
      <div className="rounded-md border border-border p-3 space-y-3"><h3 className="font-semibold">Send to a dealership's appraisal team</h3>
        {!user ? <p className="text-sm text-muted-foreground">Sign in to send your packet to a dealership.</p> : dealers.length === 0 ? <p className="text-sm text-muted-foreground">No participating dealerships are accepting trade-in photos yet. You can still share it yourself below.</p> : <>
          <label className="block text-sm">Dealership<select className={sel} value={dealerId} onChange={e => setDealerId(e.target.value)} disabled={locked}><option value="">Choose a dealership</option>{dealers.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Your name<Input value={contact.name} maxLength={100} onChange={e => setContact({ ...contact, name: e.target.value })} disabled={locked} /></label><label className="text-sm">Phone<Input value={contact.phone} type="tel" maxLength={30} onChange={e => setContact({ ...contact, phone: e.target.value })} disabled={locked} /></label><label className="text-sm">Email<Input value={contact.email} type="email" maxLength={200} onChange={e => setContact({ ...contact, email: e.target.value })} disabled={locked} /></label></div>
          {dealerId && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={locked} /><span>{consentText(dealers.find(o => o.id === dealerId)?.name ?? 'this dealership')}</span></label>}
          <Button className="h-12 w-full" disabled={locked || issues.length > 0 || !dealerId || !consent || busy === 'send'} onClick={() => void sendToDealer()}>{busy === 'send' ? <Loader2 className="animate-spin" /> : locked ? <Check /> : <Send />}{locked ? 'Sent' : 'Send to appraisal team'}</Button></>}
      </div>
      <Button variant="outline" className="w-full" onClick={() => void shareMyself()}><Share2 />Share summary myself</Button>
    </div>}
  </section>;
}
