import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { AlertTriangle, Barcode, Camera, CameraOff, Check, ImagePlus, Keyboard, Loader2, RotateCcw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { validateVin, vinFromScan, type DecodedVehicle } from '@/lib/consumer/vin';
import { decodeVehicleVin, type VinDecodeResult } from '@/lib/consumer/vin.functions';
import { readVinPhoto } from '@/lib/consumer/trade-in.functions';

export type VinVehicle = { vin: string; year: string; make: string; model: string; trim: string; body: string; engine: string; vinSource: 'barcode' | 'ocr' | 'manual' | 'none'; decoded: boolean };
type Stage = 'choose' | 'live' | 'confirm' | 'card';
const FORMATS = ['CODE_39', 'CODE_128', 'DATA_MATRIX', 'QR_CODE', 'PDF_417'] as const;
const CACHE_DAYS = 30;

/** Public NHTSA spec data only — cached on this device by VIN to avoid repeat lookups. */
function cached(vin: string): DecodedVehicle | null {
  try { const r = JSON.parse(localStorage.getItem(`dealeriq.vin.${vin}`) ?? 'null') as { at: number; v: DecodedVehicle } | null; return r && Date.now() - r.at < CACHE_DAYS * 864e5 ? r.v : null; } catch { return null; }
}
function remember(v: DecodedVehicle) { try { localStorage.setItem(`dealeriq.vin.${v.vin}`, JSON.stringify({ at: Date.now(), v })); } catch { /* storage full */ } }

async function toJpeg(file: File, max = 1600) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This photo could not be opened. Try again or choose a JPEG.'); });
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); const out = c.toDataURL('image/jpeg', 0.85); return out.length > 900_000 ? c.toDataURL('image/jpeg', 0.6) : out;
}
async function readers() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map(); hints.set(DecodeHintType.POSSIBLE_FORMATS, FORMATS.map(f => BarcodeFormat[f])); hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

/**
 * First step of every walkaround/inspection: scan the door-jamb VIN barcode, read the dash VIN plate (OCR), or type it.
 * Scanned/OCR results always need the person's confirmation; decoded details are shown for review and stay editable.
 */
export function VinStep({ initial, signedIn, startLabel, onDone }: { initial?: Partial<VinVehicle> | undefined; signedIn: boolean; startLabel: string; onDone: (v: VinVehicle) => void }) {
  const [stage, setStage] = useState<Stage>(initial?.vin ? 'confirm' : 'choose');
  const [vin, setVin] = useState(initial?.vin ?? ''), [source, setSource] = useState<VinVehicle['vinSource']>(initial?.vinSource ?? 'manual'), [checked, setChecked] = useState(initial?.vinSource === 'manual' || !!initial?.decoded);
  const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [decodeErr, setDecodeErr] = useState<VinDecodeResult['error']>(null), [warnings, setWarnings] = useState<string[]>([]);
  const [car, setCar] = useState({ year: initial?.year ?? '', make: initial?.make ?? '', model: initial?.model ?? '', trim: initial?.trim ?? '', body: initial?.body ?? '', engine: initial?.engine ?? '' }), [decoded, setDecoded] = useState(!!initial?.decoded);
  const [online, setOnline] = useState(true);
  const barcodePhoto = useRef<HTMLInputElement>(null), platePhoto = useRef<HTMLInputElement>(null);
  const decode = useServerFn(decodeVehicleVin), ocr = useServerFn(readVinPhoto);
  const val = validateVin(vin);

  useEffect(() => { const u = () => setOnline(navigator.onLine); u(); window.addEventListener('online', u); window.addEventListener('offline', u); return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u); }; }, []);

  function found(raw: string, how: 'barcode' | 'ocr') {
    const v = vinFromScan(raw);
    if (!v) { setErr(how === 'barcode' ? `The barcode was read ("${raw.slice(0, 30)}") but it is not a valid VIN. Try the other barcode on the label, read the dash plate, or type it.` : 'No valid VIN was readable in that photo. Retake it closer with no glare, or type it.'); setStage('choose'); return; }
    setVin(v); setSource(how); setChecked(false); setErr(''); setStage('confirm');
  }
  async function fromBarcodePhoto(file: File | undefined) {
    if (!file) return; setBusy('barcode'); setErr('');
    try { const url = URL.createObjectURL(file); try { const r = await (await readers()).decodeFromImageUrl(url); found(r.getText(), 'barcode'); } finally { URL.revokeObjectURL(url); } }
    catch (e) { setErr(e instanceof Error && e.message.includes('opened') ? e.message : 'No barcode was found in that photo. Fill the frame with the barcode, hold steady, avoid glare — or use the dash plate or type it.'); }
    finally { setBusy(''); }
  }
  async function fromPlatePhoto(file: File | undefined) {
    if (!file) return; if (!signedIn) { setErr('Sign in to read the VIN plate from a photo, or type the VIN.'); return; }
    if (!navigator.onLine) { setErr('Reading a VIN plate needs a connection. Type the VIN instead.'); return; }
    setBusy('ocr'); setErr('');
    try { const r = await ocr({ data: { image: await toJpeg(file) } }); if (r.vin) found(r.vin, 'ocr'); else setErr(r.error ?? 'No VIN was clearly readable. Retake closer with no glare, or type it.'); }
    catch (e) { setErr(e instanceof Error ? e.message : 'The VIN plate could not be read.'); } finally { setBusy(''); }
  }
  async function runDecode() {
    if (!val.ok) return; setDecodeErr(null); setWarnings([]);
    const hit = cached(val.vin); if (hit) { apply(hit); return; }
    if (!navigator.onLine) { setDecodeErr({ kind: 'unavailable', message: "You're offline, so the VIN can't be looked up. Enter the details yourself or retry when connected." }); setDecoded(false); setStage('card'); return; }
    setBusy('decode');
    try { const r = await decode({ data: { vin: val.vin } }); if (r.vehicle) { remember(r.vehicle); apply(r.vehicle); } else { setDecodeErr(r.error); setDecoded(false); setStage('card'); } }
    catch { setDecodeErr({ kind: 'unavailable', message: 'The VIN lookup could not be reached. Retry, or enter the details yourself.' }); setDecoded(false); setStage('card'); }
    finally { setBusy(''); }
  }
  function apply(v: DecodedVehicle) {
    setCar(c => ({ year: v.year || c.year, make: v.make || c.make, model: v.model || c.model, trim: v.trim || c.trim, body: v.body || c.body, engine: v.engine || c.engine }));
    setWarnings(v.warnings); setDecoded(true); setStage('card');
  }
  const finish = (noVin = false) => onDone({ vin: noVin ? '' : val.vin, ...car, vinSource: noVin ? 'none' : source, decoded: noVin ? false : decoded });

  return <div className="space-y-4">
    {!online && <p role="status" className="flex items-center gap-2 rounded-md border border-warning bg-warning/10 p-3 text-sm"><WifiOff className="size-4" />You're offline. Barcode scanning and typing still work; the VIN lookup will need a connection.</p>}
    {err && <p role="alert" className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm">{err}</p>}

    {stage === 'choose' && <>
      <div><h3 className="font-display text-lg font-bold">Start with the VIN</h3><p className="text-sm text-muted-foreground">Open the driver door — the VIN label with a barcode is on the door jamb. Or read the plate at the bottom of the windshield on the driver side.</p></div>
      <Button className="h-14 w-full text-base" onClick={() => { setErr(''); setStage('live'); }}><Barcode className="size-5" />Scan door-jamb barcode</Button>
      <div className="grid grid-cols-2 gap-2"><Button variant="outline" className="h-12" disabled={!!busy} onClick={() => barcodePhoto.current?.click()}>{busy === 'barcode' ? <Loader2 className="animate-spin" /> : <ImagePlus />}Barcode photo</Button><Button variant="outline" className="h-12" disabled={!!busy} onClick={() => platePhoto.current?.click()}>{busy === 'ocr' ? <Loader2 className="animate-spin" /> : <Camera />}Read dash VIN plate</Button></div>
      <input ref={barcodePhoto} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Barcode photo" onChange={e => { void fromBarcodePhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={platePhoto} type="file" accept="image/*" capture="environment" className="hidden" aria-label="VIN plate photo" onChange={e => { void fromPlatePhoto(e.target.files?.[0]); e.target.value = ''; }} />
      <Button variant="ghost" className="w-full" onClick={() => { setSource('manual'); setChecked(true); setStage('confirm'); }}><Keyboard />Type the VIN</Button>
      <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={() => { setDecoded(false); setStage('card'); setSource('none'); }}>Can't find the VIN? Enter details without it</button>
      <p className="text-xs text-muted-foreground">The camera is used only while scanning. Images are not saved. The VIN is looked up in the public NHTSA database; nothing is shared with a dealership at this step.</p>
    </>}

    {stage === 'live' && <LiveScan onResult={t => found(t, 'barcode')} onCancel={m => { setStage('choose'); if (m) setErr(m); }} />}

    {stage === 'confirm' && <div className="space-y-3">
      <h3 className="font-display text-lg font-bold">{source === 'manual' ? 'Type the VIN' : 'Check the VIN'}</h3>
      {source !== 'manual' && <p className="text-sm text-muted-foreground">{source === 'barcode' ? 'Read from the barcode.' : 'Read from the photo.'} Compare every character with the label before continuing — scans can misread.</p>}
      <Input aria-label="VIN" value={vin} maxLength={18} autoCapitalize="characters" autoComplete="off" spellCheck={false} className="h-12 font-mono text-lg tracking-widest" onChange={e => { setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); if (source !== 'manual') setChecked(false); }} placeholder="17 characters" />
      <p className={`text-sm ${val.ok ? 'text-primary' : 'text-muted-foreground'}`}>{vin.length === 0 ? '17 characters, never I, O or Q.' : val.ok ? `Valid VIN${val.checkDigit === 'valid' ? ' · check digit matches' : ''}` : val.error}</p>
      {source !== 'manual' && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={checked} onChange={e => setChecked(e.target.checked)} /><span>I compared this VIN with the label on the vehicle and it matches.</span></label>}
      <Button className="h-12 w-full" disabled={!val.ok || !checked || busy === 'decode'} onClick={() => void runDecode()}>{busy === 'decode' ? <Loader2 className="animate-spin" /> : <Check />}Confirm VIN & look up vehicle</Button>
      <Button variant="ghost" className="w-full" onClick={() => { setStage('choose'); setErr(''); }}><RotateCcw />Scan again</Button>
    </div>}

    {stage === 'card' && <div className="space-y-3 rounded-md border border-border p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">{decoded ? 'Vehicle detected — please confirm' : 'Enter vehicle details'}</p>
      {decoded && <h3 className="font-display text-xl font-bold">{[car.year, car.make, car.model, car.trim].filter(Boolean).join(' ') || 'Details incomplete'}</h3>}
      {source !== 'none' && val.ok && <p className="font-mono text-sm">VIN {val.vin}</p>}
      {decodeErr && <div role="alert" className="flex items-start gap-2 rounded-md border border-warning bg-warning/10 p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span className="flex-1">{decodeErr.message}</span>{decodeErr.kind !== 'invalid' && decodeErr.kind !== 'no_match' && <Button size="sm" variant="outline" disabled={busy === 'decode'} onClick={() => void runDecode()}>{busy === 'decode' ? <Loader2 className="animate-spin" /> : <RotateCcw />}Retry</Button>}</div>}
      {warnings.length > 0 && <ul className="list-disc pl-5 text-xs text-muted-foreground">{warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <div className="grid grid-cols-2 gap-2">{(['year', 'make', 'model', 'trim', 'body', 'engine'] as const).map(k => <label key={k} className="text-sm">{{ year: 'Year', make: 'Make', model: 'Model', trim: 'Trim', body: 'Body', engine: 'Engine' }[k]}<Input value={car[k]} maxLength={k === 'year' ? 4 : 80} inputMode={k === 'year' ? 'numeric' : undefined} placeholder={k === 'trim' && decoded && !car.trim ? 'Not provided — optional' : undefined} onChange={e => setCar({ ...car, [k]: e.target.value })} /></label>)}</div>
      {decoded && <p className="text-xs text-muted-foreground">From NHTSA's public VIN database — factory specs only, not installed options or condition. Correct anything that doesn't match.</p>}
      <Button className="h-12 w-full" disabled={!car.year || !car.make || !car.model} onClick={() => finish(source === 'none' || !val.ok)}>{startLabel}</Button>
      {(!car.year || !car.make || !car.model) && <p className="text-xs text-muted-foreground">Add year, make and model to continue.</p>}
      <Button variant="ghost" className="w-full" onClick={() => setStage(source === 'none' ? 'choose' : 'confirm')}>Back</Button>
    </div>}
  </div>;
}

/** Live rear-camera barcode scanner (Code 39/128, Data Matrix, QR, PDF417). Releases the camera on result, cancel or unmount. */
function LiveScan({ onResult, onCancel }: { onResult: (t: string) => void; onCancel: (msg?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), cb = useRef({ onResult, onCancel }); cb.current = { onResult, onCancel };
  const [status, setStatus] = useState('Starting camera…');
  useEffect(() => {
    let cancelled = false, stream: MediaStream | null = null, stop: (() => void) | undefined;
    const release = () => { stop?.(); stream?.getTracks().forEach(t => t.stop()); };
    (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
        if (cancelled || !video.current) { release(); return; }
        const reader = await readers();
        const controls = await reader.decodeFromStream(stream, video.current, r => { if (r && !cancelled) { cancelled = true; release(); cb.current.onResult(r.getText()); } });
        stop = () => controls.stop(); if (cancelled) release(); else setStatus('Point at the barcode on the door-jamb label. Hold steady about 6 in away.');
      } catch (e) {
        release(); if (cancelled) return;
        const n = e instanceof DOMException ? e.name : '';
        cb.current.onCancel(n === 'NotAllowedError' ? 'Camera permission is blocked. Allow camera access for this site in your browser settings, then try again — or take a barcode photo or type the VIN.'
          : n === 'NotFoundError' ? 'No camera was found on this device. Take a barcode photo or type the VIN.'
          : n === 'NotReadableError' ? 'The camera is being used by another app. Close it and try again.'
          : 'Live scanning is not supported in this browser. Take a barcode photo or type the VIN.');
      }
    })();
    return () => { cancelled = true; release(); };
  }, []);
  return <div className="space-y-3"><div className="relative"><video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-md bg-muted object-cover" aria-label="VIN barcode camera preview" /><div className="pointer-events-none absolute inset-x-6 top-1/2 h-16 -translate-y-1/2 rounded border-2 border-primary" /></div>
    <p role="status" className="text-sm text-muted-foreground">{status}</p><Button variant="outline" className="w-full" onClick={() => cb.current.onCancel()}><CameraOff />Stop camera</Button></div>;
}
