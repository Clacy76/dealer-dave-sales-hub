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
const STEPS: { id: Step; label: string }[] = [{ id: 'vehicle', label: 'Vehicle' }, { id: 'photos', label: 'Walkaround' }, { id: 'answers', label: 'Answers' }, { id: 'review', label: 'Review & share' }];

export type StaffContext = { dealershipId: string; dealerName: string; staffName: string };

/** One guided walkaround for shoppers and salespeople. Staff mode files straight into the staff member's own dealership. */
export function TradeInCamera({ principal, user, staff }: { principal: string | null; user: { id: string; email?: string | null } | null; staff?: StaffContext }) {
  const store = staff && user ? `staff:${user.id}:${staff.dealershipId}` : principal;
  const [list, setList] = useState<TradeDraft[]>([]), [d, setD] = useState<TradeDraft | null>(null), [step, setStep] = useState<Step>('vehicle');
  const [shotIdx, setShotIdx] = useState(0), [busy, setBusy] = useState(''), [notice, setNotice] = useState(''), [skipReason, setSkipReason] = useState('');
  const [pending, setPending] = useState<{ image: string; quality: PhotoQuality } | null>(null), [keepWhy, setKeepWhy] = useState(''), [justSaved, setJustSaved] = useState<TradePhoto | null>(null);
  const [activeFollow, setActiveFollow] = useState<string | null>(null), [dismissWhy, setDismissWhy] = useState('');
  const [privacyOk, setPrivacyOk] = useState(false), [dealers, setDealers] = useState<{ id: string; name: string }[]>([]), [dealerId, setDealerId] = useState(staff?.dealershipId ?? '');
  const [contact, setContact] = useState({ name: '', phone: '', email: staff ? '' : user?.email ?? '' }), [consent, setConsent] = useState(false);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), vinCam = useRef<HTMLInputElement>(null);
  const notes = useServerFn(tradeConditionNotes), readVin = useServerFn(readVinPhoto), decode = useServerFn(decodeVin), check = useServerFn(checkTradeShot);

  useEffect(() => { listTrades(store).then(r => setList(r.map(migrateDraft))).catch(e => setNotice(e.message)); setD(null); }, [store]);
  useEffect(() => { if (!user || staff) return; void supabase.rpc('trade_in_dealers').then(({ data }) => setDealers(data ?? [])); }, [user, staff]);
  useEffect(() => { if (!d) return; const t = setTimeout(() => { saveTrade(store, d).then(() => listTrades(store).then(r => setList(r.map(migrateDraft)))).catch(() => setNotice('This device is out of storage — your latest change was not saved.')); }, 400); return () => clearTimeout(t); }, [d, store]);

  const upd = (f: (x: TradeDraft) => TradeDraft) => setD(x => x ? { ...f(x), updatedAt: new Date().toISOString() } : x);
  const shot = TRADE_SHOTS[shotIdx]!;
  const shotPhotos = useMemo(() => d?.photos.filter(p => p.shot === shot.id) ?? [], [d, shot.id]);
  const prog = d ? progress(d) : { done: 0, total: 1, pct: 0 };
  const requiredTotal = TRADE_SHOTS.filter(s => s.required).length;
  const openFollow = (d?.followUps ?? []).filter(f => f.status === 'open');
  const isMulti = MULTI_SHOTS.includes(shot.id);
  const nextIdx = (from: number) => { const r = ROUTE.indexOf(TRADE_SHOTS[from]!.id); const n = ROUTE[r + 1]; return n ? TRADE_SHOTS.findIndex(s => s.id === n) : -1; };
  const prevIdx = (from: number) => { const r = ROUTE.indexOf(TRADE_SHOTS[from]!.id); const n = r > 0 ? ROUTE[r - 1] : undefined; return n ? TRADE_SHOTS.findIndex(s => s.id === n) : -1; };
  const goTo = (i: number) => { setPending(null); setKeepWhy(''); setSkipReason(''); setShotIdx(i); };
  const advance = () => { const n = nextIdx(shotIdx); if (n >= 0) goTo(n); else { setPending(null); setStep('answers'); } };

  async function pickPhoto(file: File | undefined) {
    if (!file || !d) return; setNotice(''); setBusy('photo');
    try { const image = await shrink(file); setPending({ image, quality: await measure(image) }); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Photo failed.'); } finally { setBusy(''); }
  }
  /** Accept the pending photo. Photos failing the quality check need an explicit reason to keep. */
  function accept(kept: boolean) {
    if (!d || !pending) return;
    if (!pending.quality.ok && !kept) return;
    if (kept && !keepWhy.trim()) { setNotice('Say why this photo is the best you can get, or retake it.'); return; }
    if (d.photos.length >= MAX_TRADE_PHOTOS && !(shotPhotos.length && !isMulti)) { setNotice(`You can add up to ${MAX_TRADE_PHOTOS} photos.`); return; }
    if (isMulti && shotPhotos.length >= MAX_PER_MULTI) { setNotice(`Up to ${MAX_PER_MULTI} photos for this step.`); return; }
    const photo: TradePhoto = { id: crypto.randomUUID(), shot: shot.id, image: pending.image, takenAt: new Date().toISOString(), quality: pending.quality, keptDespite: kept ? [...pending.quality.issues, `Kept because: ${keepWhy.trim()}`] : undefined, check: null };
    const follow = activeFollow;
    upd(x => { const skipped = { ...x.skipped }; delete skipped[shot.id]; const keep = isMulti ? x.photos : x.photos.filter(p => p.shot !== shot.id);
      return { ...x, skipped, notes: null, photos: [...keep, photo], followUps: (x.followUps ?? []).map(f => f.id === follow ? { ...f, status: 'done' as const } : f) }; });
    setPending(null); setKeepWhy(''); setJustSaved(photo); setActiveFollow(null);
    if (user) void runCheck(photo);
    if (!isMulti) setTimeout(advance, 700);
  }
  async function runCheck(photo: TradePhoto) {
    try {
      const r = await check({ data: { shot: photo.shot, image: await smaller(photo.image) } });
      if (!r.check) return;
      upd(x => { const photos = x.photos.map(p => p.id === photo.id ? { ...p, check: r.check } : p); const p2 = photos.find(p => p.id === photo.id);
        return { ...x, photos, followUps: p2 ? [...(x.followUps ?? []), ...followUpsFor(p2, x.followUps ?? [])] : x.followUps }; });
      if (!r.check.usable) setNotice(`Photo check on “${shotLabel(photo.shot)}”: ${r.check.issue ?? 'the area may not be visible'}. You can go back and retake it.`);
    } catch { /* check is advisory; photo remains saved */ }
  }
  function skip() { if (!skipReason) { setNotice('Choose why you are skipping this step.'); return; } upd(x => ({ ...x, skipped: { ...x.skipped, [shot.id]: skipReason } })); setSkipReason(''); advance(); }

  async function scanVin(file: File | undefined) {
    if (!file || !d) return; if (!user) { setNotice('Sign in to read the VIN from a photo, or type it.'); return; }
    setBusy('vin'); try { const r = await readVin({ data: { image: await shrink(file, 1600, 0.85) } }); if (r.vin) { upd(x => ({ ...x, vehicle: { ...x.vehicle, vin: r.vin! } })); setNotice(`Read VIN ${r.vin}. Check every character against the plate.`); } else setNotice(r.error ?? 'No VIN was clearly readable. Type it in.'); } finally { setBusy(''); }
  }
  async function decodeIt() {
    if (!d || !VIN_RE.test(d.vehicle.vin)) { setNotice('Enter a full 17-character VIN first.'); return; }
    setBusy('decode'); try { const r = await decode({ data: { vin: d.vehicle.vin } }); if (r.car) { const c = r.car; upd(x => ({ ...x, vehicle: { ...x.vehicle, year: c.year || x.vehicle.year, make: c.make || x.vehicle.make, model: c.model || x.vehicle.model, trim: c.trim || x.vehicle.trim } })); setNotice('Filled in from the VIN. Correct anything that does not match the vehicle.'); } else setNotice(r.error ?? 'Lookup failed.'); } finally { setBusy(''); }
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
    if (!d || !user) return; const dealer = staff ? { id: staff.dealershipId, name: staff.dealerName } : dealers.find(x => x.id === dealerId);
    if (!dealer) { setNotice('Choose a participating dealership.'); return; }
    if (!consent) { setNotice(staff ? 'Confirm the customer agreed before filing.' : 'Tick the consent box to share with the dealership.'); return; }
    if (!contact.name.trim() || (!contact.phone.trim() && !contact.email.trim())) { setNotice(staff ? 'Add the customer name and a phone or email.' : 'Add your name and a phone or email so the appraisal team can reach you.'); return; }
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
      const shots = TRADE_SHOTS.map(s => ({ shot: s.id, photos: d.photos.filter(p => p.shot === s.id).length, skipped: d.skipped[s.id] ?? null,
        flagged: d.photos.filter(p => p.shot === s.id && p.keptDespite?.length).map(p => p.keptDespite!.join(' ')).join(' | ') || null })).filter(s => s.photos || s.skipped);
      const followUps = (d.followUps ?? []).map(f => ({ shot: f.shot, kind: f.kind, where: f.where, status: f.status, dismissReason: f.dismissReason ?? null }));
      const disclosures = { ...d.disclosures, notes: d.extraNotes ?? '', followUps };
      const args = { _d: dealer.id, _submission: d.id, _contact: contact, _vehicle: d.vehicle, _disclosures: disclosures as never, _notes: d.notes as never, _shots: shots as never, _photos: paths };
      const { error } = staff ? await supabase.rpc('submit_trade_in_staff', { ...args, _consent_text: staffConsentText(staff.dealerName, staff.staffName) })
        : await supabase.rpc('submit_trade_in', { ...args, _consent_text: consentText(dealer.name) });
      if (error) throw new Error(error.message);
      upd(x => ({ ...x, sharedWith: { dealershipId: dealer.id, name: dealer.name, at: new Date().toISOString() } }));
      setNotice(staff ? `Filed to ${dealer.name}'s appraisal queue and assigned to you. Managers were alerted.` : `Sent to ${dealer.name}'s appraisal team. They will contact you. This is not an offer — they must see the vehicle to value it.`);
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Sending failed.'); } finally { setBusy(''); }
  }

  if (!d) return <section className="space-y-5">
    <div><h2 className="font-display text-xl font-bold">{staff ? 'Trade walkaround' : 'Photograph My Trade'}</h2><p className="mt-1 text-sm text-muted-foreground">A guided walk around the vehicle, one photo at a time — about 10 minutes. {staff ? 'Saved on this device until you file it to the appraisal queue.' : 'Saved on this phone until you choose to share it.'}</p></div>
    <label className="flex items-start gap-3 rounded-md border border-border p-3 text-sm"><input type="checkbox" className="mt-1" checked={privacyOk} onChange={e => setPrivacyOk(e.target.checked)} /><span>{staff ? 'I will tell the customer what is photographed and get their agreement before filing. Photos stay on this device until I file them.' : 'I understand photos and answers are stored on this device for my account. Nothing is sent to any dealership unless I pick one and agree on the last step.'} Avoid photographing people, documents or license plates. Stay on the ground, keep clear of traffic, and never touch hot or moving parts.</span></label>
    <Button className="h-14 w-full text-base" disabled={!privacyOk} onClick={() => { const n = emptyDraft(crypto.randomUUID(), new Date().toISOString()); setD(n); setStep('vehicle'); setShotIdx(0); setJustSaved(null); }}><Camera className="size-5" />Start walkaround</Button>
    {list.length > 0 && <div><h3 className="mb-2 font-semibold">Saved walkarounds</h3><ul className="divide-y divide-border border-y border-border">{list.map(t => { const p = progress(t); return <li key={t.id} className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1"><p className="truncate font-medium">{[t.vehicle.year, t.vehicle.make, t.vehicle.model].filter(Boolean).join(' ') || 'Untitled trade'}</p><p className="text-xs text-muted-foreground">{t.photos.length} photos · {p.done} of {p.total} steps{t.sharedWith ? ` · Sent to ${t.sharedWith.name}` : ' · Not sent'}</p></div>
      <Button size="sm" onClick={() => { setD(t); setPrivacyOk(true); setJustSaved(null); if (t.sharedWith) setStep('review'); else { setStep('photos'); const first = TRADE_SHOTS.findIndex(s => s.required && !t.photos.some(x => x.shot === s.id) && !t.skipped[s.id]); setShotIdx(first >= 0 ? first : 0); } }}>{t.sharedWith ? 'Open' : 'Resume'}</Button>
      <Button size="icon" variant="ghost" aria-label="Delete walkaround" onClick={async () => { if (!window.confirm('Delete this walkaround from this device? Copies already sent to a dealership are not affected.')) return; await deleteTrade(store, t.id); setList((await listTrades(store)).map(migrateDraft)); }}><Trash2 className="size-4" /></Button></li>; })}</ul></div>}
    {notice && <p role="status" className="rounded-md border border-border bg-accent p-3 text-sm">{notice}</p>}
  </section>;

  const issues = readinessIssues(d), v = d.vehicle, x = d.disclosures, locked = !!d.sharedWith, miss = missingChecklist(d);
  const setV = (k: keyof TradeDraft['vehicle'], val: string) => upd(t => ({ ...t, vehicle: { ...t.vehicle, [k]: val } }));
  const setX = <K extends keyof TradeDraft['disclosures']>(k: K, val: TradeDraft['disclosures'][K]) => upd(t => ({ ...t, disclosures: { ...t.disclosures, [k]: val } }));
  const sel = 'mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
  const reqPos = shot.required ? TRADE_SHOTS.filter(s => s.required).findIndex(s => s.id === shot.id) + 1 : 0;
  const current = activeFollow ? d.followUps?.find(f => f.id === activeFollow) : null;

  return <section className="space-y-5">
    <div className="flex items-center justify-between gap-2"><Button variant="ghost" size="sm" onClick={() => setD(null)}><ChevronLeft />{staff ? 'Walkarounds' : 'My trade-ins'}</Button><span className="text-xs text-muted-foreground">Saved on this device</span></div>
    <ol className="grid grid-cols-4 gap-1 text-center text-xs">{STEPS.map((s, i) => <li key={s.id}><button type="button" onClick={() => setStep(s.id)} className={`w-full border-b-2 pb-2 ${step === s.id ? 'border-primary font-semibold text-foreground' : 'border-border text-muted-foreground'}`}>{i + 1}. {s.label}</button></li>)}</ol>
    <div><div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Walkaround</span><span>{prog.done} of {prog.total} steps · {d.photos.length} photos</span></div><Progress value={prog.pct} aria-label="Walkaround progress" /></div>
    {notice && <p role="status" className="rounded-md border border-border bg-accent p-3 text-sm">{notice}</p>}
    {locked && <p className="rounded-md border border-border p-3 text-sm">Sent to {d.sharedWith!.name} on {new Date(d.sharedWith!.at).toLocaleString()}. Changes here stay on this device.</p>}
    {openFollow.length > 0 && step === 'photos' && shot.id !== 'followup' && <button type="button" onClick={() => goTo(TRADE_SHOTS.findIndex(s => s.id === 'followup'))} className="flex w-full items-center gap-2 rounded-md border border-warning bg-warning/10 p-3 text-left text-sm"><AlertTriangle className="size-4 shrink-0" /><span className="flex-1">{openFollow.length} close-up{openFollow.length === 1 ? '' : 's'} requested by the photo check</span><ChevronRight className="size-4" /></button>}

    {step === 'vehicle' && <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => vinCam.current?.click()} disabled={busy === 'vin'}>{busy === 'vin' ? <Loader2 className="animate-spin" /> : <Camera />}Scan VIN plate</Button><Button variant="outline" onClick={() => void decodeIt()} disabled={busy === 'decode'}>Fill from VIN</Button></div>
      <input ref={vinCam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void scanVin(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm">VIN (check every character)<Input value={v.vin} maxLength={17} autoCapitalize="characters" onChange={e => setV('vin', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
        {(['year', 'make', 'model', 'trim', 'mileage', 'color'] as const).map(k => <label key={k} className="text-sm">{{ year: 'Year', make: 'Make', model: 'Model', trim: 'Trim', mileage: 'Mileage', color: 'Color' }[k]}<Input value={v[k]} inputMode={k === 'year' || k === 'mileage' ? 'numeric' : undefined} maxLength={k === 'year' ? 4 : 60} onChange={e => setV(k, k === 'mileage' ? e.target.value.replace(/[^0-9]/g, '') : e.target.value)} /></label>)}
      </div>
      <Button className="w-full" onClick={() => setStep('photos')}>Start the walkaround<ChevronRight /></Button>
    </div>}

    {step === 'photos' && <div className="space-y-4">
      <div className="rounded-md border border-border p-3">
        <p className="text-sm font-semibold text-primary">{shot.required ? `${reqPos} of ${requiredTotal}` : 'Optional'}</p>
        <h3 className="font-display text-lg font-bold">{shot.label}</h3>
        <div className="mt-2 flex gap-3"><TopView shot={shot} /><dl className="min-w-0 space-y-2 text-sm"><div><dt className="font-semibold">Angle</dt><dd className="text-muted-foreground">{shot.angle}</dd></div><div><dt className="font-semibold">Light</dt><dd className="text-muted-foreground">{shot.light}</dd></div><div><dt className="font-semibold">Look for</dt><dd className="text-muted-foreground">{shot.look}</dd></div></dl></div>
      </div>
      {shot.id === 'followup' && <div className="space-y-2">{(d.followUps ?? []).length === 0 && <p className="text-sm text-muted-foreground">No close-ups requested.</p>}{(d.followUps ?? []).map(f => <div key={f.id} className={`rounded-md border p-3 text-sm ${activeFollow === f.id ? 'border-primary' : 'border-border'}`}><p>{f.prompt}</p>
        {f.status === 'open' ? <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant={activeFollow === f.id ? 'default' : 'outline'} onClick={() => setActiveFollow(f.id)} disabled={locked}>Take this close-up</Button><select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={activeFollow === `x:${f.id}` ? dismissWhy : ''} onChange={e => { setActiveFollow(`x:${f.id}`); setDismissWhy(e.target.value); }} aria-label="Reason to dismiss"><option value="">Dismiss — why?</option><option>Not damage — reflection, dirt or shadow</option><option>Already photographed closer</option><option>Cannot reach safely</option></select>{activeFollow === `x:${f.id}` && dismissWhy && <Button size="sm" variant="ghost" onClick={() => { upd(t => ({ ...t, followUps: (t.followUps ?? []).map(q => q.id === f.id ? { ...q, status: 'dismissed' as const, dismissReason: dismissWhy } : q) })); setActiveFollow(null); setDismissWhy(''); }}>Dismiss</Button>}</div>
          : <p className="mt-1 text-xs text-muted-foreground">{f.status === 'done' ? 'Close-up added' : `Dismissed: ${f.dismissReason}`}</p>}</div>)}</div>}
      {pending ? <div className="space-y-3"><img src={pending.image} alt={`New photo for ${shot.label}`} className="aspect-[4/3] w-full rounded-md object-cover" />
        {pending.quality.ok ? <><p className="flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />Sharp and well lit.</p><div className="grid grid-cols-2 gap-2"><Button variant="outline" className="h-12" onClick={() => setPending(null)}><RotateCcw />Retake</Button><Button className="h-12" onClick={() => accept(false)} disabled={shot.id === 'followup' && !current}>Use photo<ArrowRight /></Button></div></>
          : <><div role="alert" className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm"><p className="font-semibold">This photo may be hard for an appraiser to use:</p><ul className="list-disc pl-5">{pending.quality.issues.map(i => <li key={i}>{i}</li>)}</ul></div>
            <Button className="h-12 w-full" onClick={() => setPending(null)}><RotateCcw />Retake photo</Button>
            <div className="flex gap-2"><Input value={keepWhy} maxLength={120} onChange={e => setKeepWhy(e.target.value)} placeholder="Keep anyway — why? (flagged for appraiser)" aria-label="Reason to keep this photo" /><Button variant="outline" onClick={() => accept(true)} disabled={shot.id === 'followup' && !current}>Keep</Button></div></>}
      </div> : <>
        {shotPhotos.length > 0 ? <div className="grid grid-cols-3 gap-2">{shotPhotos.map(p => <div key={p.id} className="relative"><img src={p.image} alt={shot.label} className="aspect-[4/3] w-full rounded-md object-cover" />{(p.keptDespite?.length || p.check?.usable === false) && <AlertTriangle className="absolute left-1 top-1 size-4 text-warning" aria-label="Flagged photo" />}<Button size="sm" variant="secondary" className="absolute bottom-1 right-1 h-7 px-2" onClick={() => upd(t => ({ ...t, notes: null, photos: t.photos.filter(q => q.id !== p.id) }))}><RotateCcw className="size-3" />Retake</Button></div>)}</div>
          : d.skipped[shot.id] ? <p className="rounded-md bg-muted p-3 text-sm">Skipped: {d.skipped[shot.id]}</p> : null}
        {shotPhotos.some(p => p.check?.usable === false) && <p className="text-sm text-warning">Photo check: {shotPhotos.find(p => p.check?.usable === false)?.check?.issue} — consider retaking.</p>}
        <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={gal} type="file" accept="image/*" className="hidden" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
        {(shot.id !== 'followup' || current) && <div className="grid grid-cols-2 gap-2"><Button className="h-14 text-base" onClick={() => cam.current?.click()} disabled={locked || busy === 'photo'}>{busy === 'photo' ? <Loader2 className="animate-spin" /> : <Camera />}{shotPhotos.length && !isMulti ? 'Retake' : isMulti && shotPhotos.length ? 'Add another' : 'Take photo'}</Button><Button className="h-14" variant="outline" onClick={() => gal.current?.click()} disabled={locked || busy === 'photo'}><ImagePlus />From gallery</Button></div>}
        {shot.required && !shotPhotos.length && !locked && <div className="flex gap-2"><select className={sel + ' mt-0 flex-1'} value={skipReason} onChange={e => setSkipReason(e.target.value)} aria-label="Reason for skipping"><option value="">Skip — choose a reason</option>{SKIP_REASONS.filter(r => shot.id === 'closeups' || r !== 'No visible damage').map(r => <option key={r}>{r}</option>)}</select><Button variant="outline" onClick={skip}><SkipForward />Skip</Button></div>}
      </>}
      {justSaved && justSaved.shot !== shot.id && <div className="flex items-center gap-3 rounded-md bg-muted p-2 text-sm"><img src={justSaved.image} alt="" className="h-12 w-16 rounded object-cover" /><span>Saved: {shotLabel(justSaved.shot)}. <span className="font-semibold">Next: {TRADE_SHOTS.find(s => s.id === justSaved.shot)?.next}</span></span></div>}
      {!pending && <p className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowRight className="size-4 shrink-0" />{shot.next}</p>}
      <div className="flex justify-between"><Button variant="ghost" disabled={prevIdx(shotIdx) < 0} onClick={() => goTo(prevIdx(shotIdx))}><ChevronLeft />Back</Button>{nextIdx(shotIdx) >= 0 ? <Button variant={isMulti ? 'default' : 'ghost'} onClick={advance}>{isMulti ? 'Done — next step' : 'Next'}<ChevronRight /></Button> : <Button onClick={() => setStep('answers')}>Next: answers<ChevronRight /></Button>}</div>
      <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Jump to a step</summary><div className="mt-2 flex flex-wrap gap-1">{TRADE_SHOTS.map((s, i) => { const has = d.photos.some(p => p.shot === s.id), sk = !!d.skipped[s.id]; return <button key={s.id} type="button" onClick={() => goTo(i)} className={`rounded px-2 py-1 text-xs ${i === shotIdx ? 'ring-2 ring-primary' : ''} ${has ? 'bg-primary text-primary-foreground' : sk ? 'bg-muted text-muted-foreground line-through' : 'border border-border'}`}>{s.label}</button>; })}</div></details>
    </div>}

    {step === 'answers' && <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Everything here is self-reported by the owner. Answer what you know; "not sure" is fine.</p>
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
      <div className="rounded-md border border-border p-3 text-sm"><h3 className="mb-2 font-semibold">Photo checklist</h3>
        {miss.missing.length === 0 && miss.open.length === 0 ? <p className="flex items-center gap-2"><Check className="size-4 text-primary" />Every step has a photo or a skip reason.</p> : <ul className="space-y-1">
          {miss.missing.map(s => <li key={s.id} className="flex items-center justify-between gap-2"><span>Missing: {s.label}</span><Button size="sm" variant="outline" onClick={() => { setStep('photos'); goTo(TRADE_SHOTS.findIndex(t => t.id === s.id)); }}>Take it</Button></li>)}
          {miss.open.map(f => <li key={f.id} className="flex items-center justify-between gap-2"><span>Requested close-up: {f.where}</span><Button size="sm" variant="outline" onClick={() => { setStep('photos'); goTo(TRADE_SHOTS.findIndex(t => t.id === 'followup')); }}>Open</Button></li>)}</ul>}
        {Object.entries(d.skipped).filter(([, r]) => r).length > 0 && <p className="mt-2 text-muted-foreground">Skipped: {Object.entries(d.skipped).filter(([, r]) => r).map(([s, r]) => `${shotLabel(s)} (${r})`).join(', ')}</p>}
        {miss.flagged.length > 0 && <p className="mt-2 text-warning">{miss.flagged.length} photo{miss.flagged.length === 1 ? '' : 's'} kept despite quality warnings — flagged for the appraiser.</p>}
      </div>
      <div className="rounded-md border border-border p-3 text-sm"><h3 className="font-semibold">Condition disclosures</h3><p className="text-muted-foreground">Keys: {x.keys || '—'} · Title: {x.title || '—'} · Accidents: {x.accidents || '—'}{x.warningLights ? ` · Warning lights: ${x.warningLights}` : ''}{x.mechanical ? ` · Issues: ${x.mechanical}` : ''}</p><Button size="sm" variant="link" className="px-0" onClick={() => setStep('answers')}>Edit answers</Button></div>
      <label className="block text-sm font-semibold">Notes for the appraiser<textarea className="mt-1 min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm font-normal" maxLength={1000} value={d.extraNotes ?? ''} disabled={locked} onChange={e => upd(t => ({ ...t, extraNotes: e.target.value }))} placeholder="Anything the photos don't show — recent service, new tires, known quirks." /></label>
      <div className="rounded-md border border-border p-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">AI visible-condition notes</h3><Button size="sm" variant="outline" onClick={() => void runNotes()} disabled={!!busy || !d.photos.length || locked}>{busy === 'notes' ? <Loader2 className="animate-spin" /> : <Sparkles />}{d.notes ? 'Redo' : 'Generate'}</Button></div>
        {d.notes ? <div className="mt-2 space-y-2 text-sm"><p>{d.notes.summary}</p>{d.notes.odometerReading && <p>Odometer as read from photo: {d.notes.odometerReading}</p>}{d.notes.warningLightsVisible.length > 0 && <p>Warning lights visible: {d.notes.warningLightsVisible.join(', ')}</p>}{d.notes.visibleDamage.length > 0 && <ul className="list-disc pl-5">{d.notes.visibleDamage.map((m, i) => <li key={i}>{shotLabel(m.shot)}: {m.description}</li>)}</ul>}{d.notes.limitations.length > 0 && <p className="text-xs text-muted-foreground">Limits: {d.notes.limitations.join(' ')}</p>}<p className="text-xs text-muted-foreground">Possible issues only, from what is visible. Not a valuation or mechanical diagnosis.</p></div>
          : <p className="mt-1 text-sm text-muted-foreground">Optional. Describes visible condition only (up to 14 photos are reviewed).</p>}</div>
      {issues.length > 0 && <ul className="list-disc space-y-1 rounded-md border border-border p-3 pl-8 text-sm">{issues.map(i => <li key={i}>{i}</li>)}</ul>}
      <div className="space-y-3 rounded-md border border-border p-3"><h3 className="font-semibold">{staff ? `File to ${staff.dealerName} appraisal queue` : "Send to a dealership's appraisal team"}</h3>
        {!user ? <p className="text-sm text-muted-foreground">Sign in to send your packet to a dealership.</p> : !staff && dealers.length === 0 ? <p className="text-sm text-muted-foreground">No participating dealerships are accepting trade-in photos yet. You can still share it yourself below.</p> : <>
          {!staff && <label className="block text-sm">Dealership<select className={sel} value={dealerId} onChange={e => setDealerId(e.target.value)} disabled={locked}><option value="">Choose a dealership</option>{dealers.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
          <div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">{staff ? 'Customer name' : 'Your name'}<Input value={contact.name} maxLength={100} onChange={e => setContact({ ...contact, name: e.target.value })} disabled={locked} /></label><label className="text-sm">Phone<Input value={contact.phone} type="tel" maxLength={30} onChange={e => setContact({ ...contact, phone: e.target.value })} disabled={locked} /></label><label className="text-sm">Email<Input value={contact.email} type="email" maxLength={200} onChange={e => setContact({ ...contact, email: e.target.value })} disabled={locked} /></label></div>
          {dealerId && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={locked} /><span>{staff ? staffConsentText(staff.dealerName, staff.staffName) : consentText(dealers.find(o => o.id === dealerId)?.name ?? 'this dealership')}</span></label>}
          <Button className="h-12 w-full" disabled={locked || issues.length > 0 || !dealerId || !consent || busy === 'send'} onClick={() => void sendToDealer()}>{busy === 'send' ? <Loader2 className="animate-spin" /> : locked ? <Check /> : <Send />}{locked ? 'Sent' : staff ? 'File for appraisal' : 'Send to appraisal team'}</Button></>}
      </div>
      {!staff && <Button variant="outline" className="w-full" onClick={() => void shareMyself()}><Share2 />Share summary myself</Button>}
    </div>}
  </section>;
}
