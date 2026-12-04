import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AlertTriangle, Camera, Check, ImagePlus, Keyboard, Loader2, Mic, RotateCcw, ScanLine, Square, Volume2, WifiOff } from 'lucide-react';
import { CarScanner } from './CarScanner';
import { vinBarcodeReader } from '@/lib/consumer/barcode-reader';
import { useDictation } from '@/components/assistant/useDictation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { spokenToVin, validateVin, vinFromScan, vinGroups, type DecodedVehicle } from '@/lib/consumer/vin';
import { decodeVehicleVin, type VinDecodeResult } from '@/lib/consumer/vin.functions';
import { VehicleSpecifications } from './VehicleSpecifications';
import { specificationsSchema, specificationsMatch, type Specifications } from '@/lib/vehicles/specifications';
import { readVinPhoto } from '@/lib/consumer/trade-in.functions';

export type VinVehicle = { vin: string; year: string; make: string; model: string; trim: string; body: string; engine: string; vinSource: 'barcode' | 'ocr' | 'voice' | 'manual' | 'none'; decoded: boolean; specifications?: Specifications | undefined };
type Stage = 'choose' | 'scan' | 'speak' | 'live' | 'confirm' | 'card';
const CACHE_DAYS = 30;

/** Public NHTSA spec data only — cached on this device by VIN to avoid repeat lookups. */
function cached(vin: string): DecodedVehicle | null {
  try { const r = JSON.parse(localStorage.getItem(`dealeriq.vin.${vin}`) ?? 'null') as { at: number; v: DecodedVehicle } | null; return r && r.v.vin === vin && specificationsSchema.safeParse(r.v.specifications).success && Date.now() - r.at < CACHE_DAYS * 864e5 ? r.v : null; } catch { return null; }
}
function remember(v: DecodedVehicle) { try { localStorage.setItem(`dealeriq.vin.${v.vin}`, JSON.stringify({ at: Date.now(), v })); } catch { /* storage full */ } }

async function toJpeg(file: File, max = 1600) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This photo could not be opened. Try again or choose a JPEG.'); });
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); const out = c.toDataURL('image/jpeg', 0.85); return out.length > 900_000 ? c.toDataURL('image/jpeg', 0.6) : out;
}
/**
 * First step of every walkaround/inspection: scan the door-jamb VIN barcode, read the dash VIN plate (OCR), or type it.
 * Dealer captures look up automatically; shopper confirmation remains. Final vehicle review stays editable.
 */
export function VinStep({ initial, signedIn, startLabel, onDone, autoLookup = false, readPlate }: { initial?: Partial<VinVehicle> | undefined; signedIn: boolean; startLabel: string; onDone: (v: VinVehicle) => void; autoLookup?: boolean; /** Scoped public reader (e.g. sales card demo) used instead of the signed-in OCR. */ readPlate?: (image: string) => Promise<{ vin: string | null; error: string | null }> }) {
  const [stage, setStage] = useState<Stage>(initial?.vin ? 'confirm' : 'choose');
  const [vin, setVin] = useState(initial?.vin ?? ''), [source, setSource] = useState<VinVehicle['vinSource']>(initial?.vinSource ?? 'manual'), [checked, setChecked] = useState(initial?.vinSource === 'manual' || !!initial?.decoded);
  const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [decodeErr, setDecodeErr] = useState<VinDecodeResult['error']>(null), [warnings, setWarnings] = useState<string[]>([]);
  const [car, setCar] = useState({ year: initial?.year ?? '', make: initial?.make ?? '', model: initial?.model ?? '', trim: initial?.trim ?? '', body: initial?.body ?? '', engine: initial?.engine ?? '' }), [decoded, setDecoded] = useState(!!initial?.decoded);
  const [online, setOnline] = useState(true);
  const [specifications, setSpecifications] = useState<Specifications | undefined>(initial?.specifications);
  const barcodePhoto = useRef<HTMLInputElement>(null), platePhoto = useRef<HTMLInputElement>(null);
  const decode = useServerFn(decodeVehicleVin), ocr = useServerFn(readVinPhoto);
  const val = validateVin(vin);
  const generation = useRef(0);
  const pendingVin = useRef<string | null>(null);
  const invalidate = () => { generation.current++; pendingVin.current = null; setBusy(''); setSpecifications(undefined); };
  useEffect(() => () => { generation.current++; }, []);

  useEffect(() => { const u = () => setOnline(navigator.onLine); u(); window.addEventListener('online', u); window.addEventListener('offline', u); return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); }; }, []);

  function found(raw: string, how: 'barcode' | 'ocr') {
    const v = vinFromScan(raw);
    if (!v) { setErr(how === 'barcode' ? `The barcode was read ("${raw.slice(0, 30)}") but it is not a valid VIN. Try the other barcode on the label, read the dash plate, or type it.` : 'No valid VIN was readable in that photo. Retake it closer with no glare, or type it.'); setStage('choose'); return; }
    invalidate(); setVin(v); setSource(how); setChecked(false); setErr(''); setDecoded(false); setCar({year: '', make: '', model: '', trim: '', body: '', engine: ''}); setStage('confirm');
    if (autoLookup) void runDecode(v);
  }
  async function fromBarcodePhoto(file: File | undefined) {
    if (!file) return; invalidate(); const request = generation.current; setBusy('barcode'); setErr('');
    try { const url = URL.createObjectURL(file); try { const r = await (await vinBarcodeReader()).decodeFromImageUrl(url); if (request === generation.current) found(r.getText(), 'barcode'); } finally { URL.revokeObjectURL(url); } }
    catch (e) { if (request !== generation.current) return; setErr(e instanceof Error && e.message.includes('opened') ? e.message : 'No barcode was found in that photo. Fill the frame with the barcode, hold steady, avoid glare — or use the dash plate or type it.'); }
    finally { if (request === generation.current) setBusy(''); }
  }
  async function fromPlatePhoto(file: File | undefined) {
    if (!file) return; if (!signedIn && !readPlate) { setErr('Sign in to read the VIN plate from a photo, or type the VIN.'); return; }
    if (!navigator.onLine) { setErr('Reading a VIN plate needs a connection. Type the VIN instead.'); return; }
    invalidate(); const request = generation.current; setBusy('ocr'); setErr('');
    try { const image = await toJpeg(file); const r = readPlate ? await readPlate(image) : await ocr({ data: { image } }); if (request !== generation.current) return; if (r.vin) found(r.vin, 'ocr'); else setErr(r.error ?? 'No VIN was clearly readable. Retake closer with no glare, or type it.'); }
    catch (e) { if (request === generation.current) setErr(e instanceof Error ? e.message : 'The VIN plate could not be read.'); } finally { if (request === generation.current) setBusy(''); }
  }
  async function readCapturedPhoto(image: string) {
    if ((!signedIn && !readPlate) || !navigator.onLine) return null;
    const r = readPlate ? await readPlate(image) : await ocr({ data: { image } });
    return r.vin;
  }
  async function runDecode(raw = vin) {
    const valid = validateVin(raw); if (!valid.ok || pendingVin.current === valid.vin) return;
    const request = ++generation.current; pendingVin.current = valid.vin;
    setDecodeErr(null); setWarnings([]); setDecoded(false); setSpecifications(undefined); setCar({year:'',make:'',model:'',trim:'',body:'',engine:''});
    const current = () => generation.current === request;
    if (autoLookup) setStage('card');
    setBusy('decode');
    try {
      const hit = cached(valid.vin); if (hit) { if (current()) apply(hit); return; }
      if (!navigator.onLine) throw new Error('offline');
      const r = await decode({ data: { vin: valid.vin } });
      if (!current()) return;
      if (r.vehicle) { remember(r.vehicle); apply(r.vehicle); }
      else { setDecodeErr(r.error); setDecoded(false); setStage('card'); }
    } catch {
      if (!current()) return;
      setDecodeErr({ kind: 'unavailable', message: 'The VIN lookup could not be reached. Retry, or enter the details yourself.' }); setDecoded(false); setStage('card');
    } finally { if (current()) { pendingVin.current = null; setBusy(''); } }
  }
  function apply(v: DecodedVehicle) {
    setCar({year:v.year,make:v.make,model:v.model,trim:v.trim,body:v.body,engine:v.engine});
    setSpecifications(v.specifications);
    setWarnings(v.warnings); setDecoded(true); setStage('card');
  }
  const finish = (noVin = false) => onDone({ vin: noVin ? '' : val.vin, ...car, vinSource: noVin ? 'none' : source, decoded: noVin ? false : decoded, ...(specificationsMatch(specifications,{vin:val.vin,...car}) ? {specifications} : {}) });

  return <div className="space-y-4">
      <input ref={barcodePhoto} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Barcode photo" onChange={e => { void fromBarcodePhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={platePhoto} type="file" accept="image/*" capture="environment" className="hidden" aria-label="VIN plate photo" onChange={e => { void fromPlatePhoto(e.target.files?.[0]); e.target.value = ''; }} />

    {!online && <p role="status" className="flex items-center gap-2 rounded-md border border-warning bg-warning/10 p-3 text-sm"><WifiOff className="size-4" />You're offline. Barcode scanning and typing still work; the VIN lookup will need a connection.</p>}
    {err && <p role="alert" className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm">{err}</p>}

    {(stage === 'choose' || stage === 'scan') && <div className="diq-panel space-y-4 p-4">
      <div><p className="diq-eyebrow">Step 1 · Vehicle ID</p><h3 className="mt-1 font-display text-xl font-bold">Start with the VIN</h3><p className="mt-1 text-sm text-muted-foreground">Find it on the driver door-jamb label (with a barcode) or the plate at the base of the windshield.</p></div>
      <div role="group" aria-label="How do you want to enter the VIN?" className="grid grid-cols-3 gap-2">
        <Button type="button" className="diq-choice h-auto" onClick={() => { invalidate(); setErr(''); setStage('live'); }}><ScanLine className="size-6" />Start Scan</Button>
        <button type="button" className="diq-choice" onClick={() => { setErr(''); setStage('speak'); }}><Mic className="size-6 text-primary" />Speak</button>
        <button type="button" className="diq-choice" onClick={() => { invalidate(); setSource('manual'); setChecked(true); setStage('confirm'); }}><Keyboard className="size-6 text-primary" />Type</button>
      </div>
      <div className="space-y-2">
        <div className="grid min-w-0 grid-cols-1 gap-2">
          <Button variant="outline" className="h-auto min-h-12 w-full min-w-0 justify-start whitespace-normal rounded-lg px-4 py-3 text-left" disabled={!!busy} onClick={() => barcodePhoto.current?.click()}>
            {busy === 'barcode' ? <Loader2 className="shrink-0 animate-spin" /> : <ImagePlus className="shrink-0" />}
            <span className="min-w-0 break-words">Barcode photo</span>
          </Button>
          <Button variant="outline" className="h-auto min-h-12 w-full min-w-0 justify-start whitespace-normal rounded-lg px-4 py-3 text-left" disabled={!!busy} onClick={() => platePhoto.current?.click()}>
            {busy === 'ocr' ? <Loader2 className="shrink-0 animate-spin" /> : <Camera className="shrink-0" />}
            <span className="min-w-0 break-words">Dash VIN plate</span>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Live scanning reads barcodes, not VIN letters. Use Dash VIN plate for a photo of the printed letters.</p>
      </div>
      <button type="button" className="w-full text-center text-sm text-muted-foreground underline underline-offset-4" onClick={() => { setDecoded(false); setStage('card'); setSource('none'); }}>Can't find the VIN? Enter details without it</button>
      <p className="text-xs text-muted-foreground">Camera and microphone are used only while you scan or speak. Nothing is saved or shared with a dealership at this step; the VIN is checked against NHTSA's public database.</p>
    </div>}

    {stage === 'speak' && <SpeakVin onResult={t => { const v = spokenToVin(t); setVin(v); setSource('voice'); setChecked(false); setStage('confirm'); if (!validateVin(v).ok) setErr(`We heard “${t.slice(0, 80)}”. Fix the VIN below by typing, or speak it again.`); }} onCancel={() => setStage('choose')} />}

    {stage === 'live' && <CarScanner autoStart vinOnly onPhoto={readCapturedPhoto} onPlatePhoto={() => { invalidate(); setStage('choose'); platePhoto.current?.click(); }} onScan={(t, how = 'barcode') => found(t, how)} onCancel={() => { invalidate(); setSource('manual'); setChecked(true); setStage('confirm'); }} />}

    {stage === 'confirm' && <div className="diq-panel space-y-3 p-4">
      <h3 className="font-display text-lg font-bold">{source === 'manual' ? 'Type the VIN' : 'Check the VIN'}</h3>
      {source !== 'manual' && <p className="text-sm text-muted-foreground">{source === 'barcode' ? 'Read from the barcode.' : source === 'voice' ? 'From what you said — spoken VINs are easy to mishear.' : 'Read from the photo.'} Compare every character with the label before continuing. You can type to fix it.</p>}
      {val.ok && source !== 'manual' && <div className="flex items-center gap-2"><p className="flex flex-1 flex-wrap gap-1.5 font-mono text-lg font-bold" aria-label={`VIN reads ${val.vin.split('').join(' ')}`}>{vinGroups(val.vin).map((g, i) => <span key={i} className="rounded-md border border-border bg-muted px-2 py-0.5">{g}</span>)}</p>{typeof speechSynthesis !== 'undefined' && <Button size="icon" variant="outline" className="min-h-11 min-w-11" aria-label="Read the VIN aloud" onClick={() => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(vinGroups(val.vin).map(g => g.split('').join(' ')).join(', ')); u.rate = 0.8; speechSynthesis.speak(u); }}><Volume2 /></Button>}</div>}
      <Input aria-label="VIN" value={vin} maxLength={18} autoCapitalize="characters" autoComplete="off" spellCheck={false} className="h-12 font-mono text-lg tracking-widest" onChange={e => { invalidate(); setDecoded(false); setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); if (source !== 'manual') setChecked(false); }} placeholder="17 characters" />
      <p className={`text-sm ${val.ok ? 'text-primary' : 'text-muted-foreground'}`}>{vin.length === 0 ? '17 characters, never I, O or Q.' : val.ok ? `Valid VIN${val.checkDigit === 'valid' ? ' · check digit matches' : ''}` : val.error}</p>
      {source !== 'manual' && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={checked} onChange={e => setChecked(e.target.checked)} /><span>I compared this VIN with the label on the vehicle and it matches.</span></label>}
      <Button className="diq-capture w-full" disabled={!val.ok || !checked || busy === 'decode'} onClick={() => void runDecode()}>{busy === 'decode' ? <Loader2 className="animate-spin" /> : <Check />}Confirm VIN & look up vehicle</Button>
      <Button variant="ghost" className="w-full" onClick={() => { invalidate(); setStage('choose'); setErr(''); }}><RotateCcw />Scan again</Button>
    </div>}

    {stage === 'card' && <div className="diq-panel space-y-3 p-4">
      <p className="diq-eyebrow">{decoded ? 'Vehicle detected — please confirm' : 'Enter vehicle details'}</p>
      {decoded && <h3 className="font-display text-xl font-bold">{[car.year, car.make, car.model, car.trim].filter(Boolean).join(' ') || 'Details incomplete'}</h3>}
      {source !== 'none' && val.ok && <p className="font-mono text-sm">VIN {val.vin}</p>}
      {busy === 'decode' && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" />Looking up vehicle…</p>}
      {autoLookup && <label className="block text-sm">VIN<Input aria-label="VIN" value={vin} maxLength={18} onChange={e => { invalidate(); setDecoded(false); setVin(e.target.value.toUpperCase()); }} /></label>}
      {autoLookup && <Button variant="outline" disabled={!val.ok || busy === 'decode'} onClick={() => void runDecode()}>Look up VIN</Button>}
      {decodeErr && <div role="alert" className="flex items-start gap-2 rounded-md border border-warning bg-warning/10 p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span className="flex-1">{decodeErr.message}</span>{decodeErr.kind !== 'invalid' && decodeErr.kind !== 'no_match' && <Button size="sm" variant="outline" disabled={busy === 'decode'} onClick={() => void runDecode()}>{busy === 'decode' ? <Loader2 className="animate-spin" /> : <RotateCcw />}Retry</Button>}</div>}
      {warnings.length > 0 && <ul className="list-disc pl-5 text-xs text-muted-foreground">{warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <div className="grid grid-cols-2 gap-2">{(['year', 'make', 'model', 'trim', 'body', 'engine'] as const).map(k => <label key={k} className="text-sm">{{ year: 'Year', make: 'Make', model: 'Model', trim: 'Trim', body: 'Body', engine: 'Engine' }[k]}<Input className="h-11" value={car[k]} maxLength={k === 'year' ? 4 : 80} inputMode={k === 'year' ? 'numeric' : undefined} placeholder={k === 'trim' && decoded && !car.trim ? 'Not provided — optional' : undefined} onChange={e => { invalidate(); setCar({ ...car, [k]: e.target.value }); }} /></label>)}</div>
      <VehicleSpecifications report={specificationsMatch(specifications,{vin:val.vin,...car}) ? specifications : undefined}/>
      {decoded && <p className="text-xs text-muted-foreground">From NHTSA's public VIN database — factory specs only, not installed options or condition. Correct anything that doesn't match.</p>}
      <Button className="diq-capture w-full" disabled={busy === 'decode' || !car.year || !car.make || !car.model} onClick={() => finish(source === 'none' || !val.ok)}>{startLabel}</Button>
      {(!car.year || !car.make || !car.model) && <p className="text-xs text-muted-foreground">Add year, make and model to continue.</p>}
      <Button variant="ghost" className="w-full" onClick={() => { invalidate(); setStage(source === 'none' ? 'choose' : 'confirm'); }}>Back</Button>
    </div>}
  </div>;
}

/** Hands-free VIN dictation. Produces only a candidate; the caller requires readback + confirmation. */
function SpeakVin({ onResult, onCancel }: { onResult: (t: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const mic = useDictation(setText, { autoStopMs: 3000, onFinal: t => onResult(t) });
  useEffect(() => { if (mic.supported) mic.start(''); }, [mic.supported]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = mic.listening || mic.starting;
  return <div className="diq-panel space-y-4 p-4" aria-live="polite">
    <p className="diq-eyebrow">Speak the VIN</p>
    {!mic.supported ? <p className="text-sm">Voice input isn't available in this browser. Type the VIN or scan it instead.</p> : <>
      <div className="flex items-center gap-3"><span className={`grid size-14 place-items-center rounded-full ${live ? 'bg-destructive text-destructive-foreground' : 'bg-muted'}`}><Mic className={live ? 'diq-pulse size-6' : 'size-6'} /></span><div><p className="font-semibold">{mic.starting ? 'Starting microphone…' : live ? 'Listening…' : 'Microphone off'}</p><p className="text-sm text-muted-foreground">Say each character clearly, e.g. “one, H, G, Charlie…”. Pause when done.</p></div></div>
      <p className="min-h-8 rounded-md bg-muted p-2 font-mono text-sm">{[text, mic.interim].filter(Boolean).join(' ') || '…'}</p>
      {mic.error && <p role="alert" className="text-sm text-destructive">{mic.error}</p>}
      <div className="grid grid-cols-2 gap-2">{live ? <Button variant="destructive" className="h-12" onClick={() => mic.stop()}><Square />Done</Button> : <Button className="h-12" onClick={() => { setText(''); mic.start(''); }}><RotateCcw />{text ? 'Speak again' : 'Start'}</Button>}<Button variant="outline" className="h-12" onClick={() => { mic.cancel(); onCancel(); }}>Back</Button></div>
      {!live && text && <Button variant="ghost" className="w-full" onClick={() => onResult(text)}>Use what I said</Button>}</>}
  </div>;
}
