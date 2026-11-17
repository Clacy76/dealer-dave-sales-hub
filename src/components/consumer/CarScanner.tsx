import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Camera, CameraOff, Keyboard, Loader2, ScanLine } from 'lucide-react';
import { vinBarcodeReader } from '@/lib/consumer/barcode-reader';
import { vinFromScan } from '@/lib/consumer/vin';
import { cameraImageRect } from '@/lib/consumer/camera-geometry';
import { scanInput } from '@/lib/consumer/shopping';

type Phase = 'idle' | 'starting' | 'scanning' | 'error' | 'captured';
export const CAMERA_START_TIMEOUT_MS = 15_000;
export const BARCODE_TIMEOUT_MS = 30_000;
function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission is blocked. Allow Camera for this site in browser settings (or device settings for the installed app), then retry. You can also type the VIN or upload a photo.';
  if (name === 'NotFoundError') return 'No camera was found. Connect a camera and retry, or type the VIN or upload a photo.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera could not open. Close other apps using it, then retry, or type the VIN or upload a photo.';
  return 'Live scanning could not start in this browser. Try Safari or Chrome over HTTPS, retry, or type the VIN or upload a photo.';
}
export function CarScanner({ onScan, onCancel, vinOnly = false, autoStart = false, onPlatePhoto }: {
  onScan: (s: string) => void; onCancel?: () => void; vinOnly?: boolean; autoStart?: boolean; onPlatePhoto?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onScan, onCancel }); callbacks.current = { onScan, onCancel };
  const release = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [captured, setCaptured] = useState('');
  const [imageRect, setImageRect] = useState<ReturnType<typeof cameraImageRect>>(null);
  useEffect(() => {
    const element = video.current; if (!element) return;
    const measure = () => setImageRect(cameraImageRect(element.clientWidth, element.clientHeight, element.videoWidth, element.videoHeight));
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    element.addEventListener('loadedmetadata', measure); element.addEventListener('resize', measure); window.addEventListener('resize', measure); window.addEventListener('orientationchange', measure);
    measure();
    return () => { observer?.disconnect(); element.removeEventListener('loadedmetadata', measure); element.removeEventListener('resize', measure); window.removeEventListener('resize', measure); window.removeEventListener('orientationchange', measure); };
  }, []);
  async function start() {
    release.current(); setCaptured(''); setMessage(''); setPhase('starting');
    let ended = false, stream: MediaStream | undefined, controls: { stop: () => void } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const element = video.current;
    const cleanup = () => {
      ended = true; clearTimeout(timer); controls?.stop();
      stream?.getTracks().forEach(track => track.stop());
      if (element && element.srcObject === stream) element.srcObject = null;
    };
    release.current = cleanup;
    const fail = (text: string) => { if (ended) return; cleanup(); setMessage(text); setPhase('error'); };
    timer = setTimeout(() => fail('Camera startup timed out. Respond to the camera permission request, then retry, or type the VIN or upload a photo.'), CAMERA_START_TIMEOUT_MS);
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        fail('Live scanning needs HTTPS and a browser with camera access. Open this page in Safari or Chrome, or type the VIN or upload a photo.'); return;
      }
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
      if (ended || !element) { cleanup(); return; }
      const reader = await vinBarcodeReader();
      if (ended) { cleanup(); return; }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => fail('Camera access ended. Retry, or type the VIN or upload a photo.'), { once: true }));
      controls = await reader.decodeFromStream(stream, element, (result, _error, liveControls) => {
        if (ended || !result) return;
        const raw = result.getText();
        const vin = vinFromScan(raw);
        let value = vin;
        if (!vinOnly && !value) { try { const parsed = scanInput(raw); if (parsed.kind === 'url') value = parsed.value; } catch { /* keep looking */ } }
        if (!value) { setMessage('Barcode read, but no valid VIN found. Try the VIN barcode on the door-jamb label, or type the VIN.'); return; }
        // Latch before notifying the parent, including results during reader setup.
        liveControls.stop(); cleanup(); setCaptured(value); setPhase('captured'); callbacks.current.onScan(value);
      });
      if (ended) { cleanup(); return; }
      clearTimeout(timer); setPhase('scanning');
      timer = setTimeout(() => fail('No VIN barcode found after 30 seconds. Move closer, avoid glare and keep the whole barcode in view, then retry. For printed VIN letters, use a VIN plate photo or type the VIN.'), BARCODE_TIMEOUT_MS);
    } catch (error) { fail(cameraError(error)); }
  }
  const startRef = useRef(start); startRef.current = start;
  useEffect(() => {
    if (autoStart) void startRef.current(); // mounted only by a Start Scan click
    const pause = () => { release.current(); setPhase('idle'); setMessage('Camera stopped. Start Scan to resume.'); };
    const hidden = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hidden); window.addEventListener('pagehide', pause);
    return () => { release.current(); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', pause); };
  }, [autoStart]);
  const active = phase === 'starting' || phase === 'scanning';
  const cancel = () => { release.current(); setPhase('idle'); setMessage(''); if (callbacks.current.onCancel) callbacks.current.onCancel(); else callbacks.current.onScan(''); };
  return <div className="space-y-3">
    {!active && <Button className="h-14 w-full text-lg" onClick={() => void start()}><ScanLine />{phase === 'error' ? 'Retry scan' : 'Start Scan'}</Button>}
    <div className={active ? 'relative' : 'hidden'}><video ref={video} autoPlay muted playsInline className="h-[50dvh] max-h-96 w-full rounded-md bg-muted object-contain" aria-label="QR and VIN camera preview" />{imageRect && <div data-camera-guide className="pointer-events-none absolute rounded border-2 border-primary" style={{ left: imageRect.left + imageRect.width * 0.08, top: imageRect.top + imageRect.height * 0.25, width: imageRect.width * 0.84, height: imageRect.height * 0.5 }} />}</div>
    <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">{phase === 'starting' && <Loader2 className="size-4 animate-spin" />}{phase === 'starting' ? 'Starting camera… Allow camera access when asked.' : phase === 'scanning' ? 'Scanning… Hold the whole VIN barcode inside the frame, about 6 inches away, with no glare.' : phase === 'captured' ? `Captured: ${captured}` : 'Scan the VIN barcode on the driver door-jamb label.'}</p>
    <p className="text-sm text-muted-foreground">Live scanning reads barcodes{vinOnly ? '' : ' and vehicle QR codes'}, not printed VIN letters. For letters on the dash plate, use {vinOnly ? 'Dash VIN plate photo' : 'Photograph / upload window sticker'}, or type the VIN.</p>
    {message && <p role={phase === 'error' ? 'alert' : 'status'} className="text-sm text-destructive">{message}</p>}
    <div className="flex flex-wrap gap-2">{active && <Button variant="outline" onClick={() => { release.current(); setPhase('idle'); setMessage('Camera stopped.'); }}><CameraOff />Stop camera</Button>}{onPlatePhoto && <Button variant="outline" onClick={() => { release.current(); setPhase('idle'); onPlatePhoto(); }}><Camera />Printed VIN photo</Button>}{onCancel && <Button variant="outline" onClick={cancel}><Keyboard />Type VIN / go back</Button>}</div>
  </div>;
}
