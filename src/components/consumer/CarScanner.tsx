import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Camera, CameraOff, Keyboard, Loader2, RotateCcw, ScanLine } from 'lucide-react';
import { vinBarcodeReader } from '@/lib/consumer/barcode-reader';
import { vinFromScan } from '@/lib/consumer/vin';
import { cameraImageRect } from '@/lib/consumer/camera-geometry';
import { scanInput } from '@/lib/consumer/shopping';
import { MAX_IMAGE_CHARS } from '@/lib/consumer/inspection';

type Phase = 'idle' | 'starting' | 'scanning' | 'reading' | 'error' | 'captured';
export const CAMERA_START_TIMEOUT_MS = 15_000;
export const BARCODE_TIMEOUT_MS = 30_000;

function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission is blocked. Allow Camera for this site in browser settings (or device settings for the installed app), then retry. You can also type the VIN or upload a photo.';
  if (name === 'NotFoundError') return 'No camera was found. Connect a camera and retry, or type the VIN or upload a photo.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera could not open. Close other apps using it, then retry, or type the VIN or upload a photo.';
  return 'Live scanning could not start in this browser. Try Safari or Chrome over HTTPS, retry, or type the VIN or upload a photo.';
}

export function CarScanner({ onScan, onCancel, vinOnly = false, autoStart = false, onPlatePhoto, onPhoto }: {
  onScan: (s: string, source?: 'barcode' | 'ocr') => void;
  onCancel?: () => void;
  vinOnly?: boolean;
  autoStart?: boolean;
  onPlatePhoto?: () => void;
  /** Existing printed-VIN image reader. Barcode recognition is always attempted first. */
  onPhoto?: (image: string) => Promise<string | null>;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onScan, onCancel, onPhoto });
  callbacks.current = { onScan, onCancel, onPhoto };
  const release = useRef<() => void>(() => {});
  const captureGeneration = useRef(0);
  const capturing = useRef(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [captured, setCaptured] = useState('');
  const [capturedImage, setCapturedImage] = useState('');
  const [imageRect, setImageRect] = useState<ReturnType<typeof cameraImageRect>>(null);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const measure = () => setImageRect(cameraImageRect(element.clientWidth, element.clientHeight, element.videoWidth, element.videoHeight));
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    element.addEventListener('loadedmetadata', measure);
    element.addEventListener('resize', measure);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    measure();
    return () => {
      observer?.disconnect();
      element.removeEventListener('loadedmetadata', measure);
      element.removeEventListener('resize', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, []);

  function scannedValue(raw: string) {
    const vin = vinFromScan(raw);
    if (vin || vinOnly) return vin;
    try {
      const parsed = scanInput(raw);
      return parsed.kind === 'url' ? parsed.value : null;
    } catch {
      return null;
    }
  }

  async function start() {
    captureGeneration.current++;
    capturing.current = false;
    release.current();
    setCaptured('');
    setCapturedImage('');
    setMessage('');
    setPhase('starting');
    let ended = false, stream: MediaStream | undefined, controls: { stop: () => void } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const element = video.current;
    const cleanup = () => {
      ended = true;
      clearTimeout(timer);
      controls?.stop();
      stream?.getTracks().forEach(track => track.stop());
      if (element && element.srcObject === stream) element.srcObject = null;
    };
    release.current = cleanup;
    const fail = (text: string) => {
      if (ended) return;
      cleanup();
      setMessage(text);
      setPhase('error');
    };
    timer = setTimeout(() => fail('Camera startup timed out. Respond to the camera permission request, then retry, or type the VIN or upload a photo.'), CAMERA_START_TIMEOUT_MS);
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        fail('Live scanning needs HTTPS and a browser with camera access. Open this page in Safari or Chrome, or type the VIN or upload a photo.');
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
      if (ended || !element) { cleanup(); return; }
      const reader = await vinBarcodeReader();
      if (ended) { cleanup(); return; }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => fail('Camera access ended. Retry, or type the VIN or upload a photo.'), { once: true }));
      controls = await reader.decodeFromStream(stream, element, (result, _error, liveControls) => {
        if (ended || !result || capturing.current) return;
        const value = scannedValue(result.getText());
        if (!value) {
          setMessage('Barcode read, but no valid VIN found. Try the VIN barcode on the door-jamb label, take a photo, or type the VIN.');
          return;
        }
        // Latch before notifying the parent, including results during reader setup.
        liveControls.stop();
        cleanup();
        setCaptured(value);
        setPhase('captured');
        callbacks.current.onScan(value);
      });
      if (ended) { cleanup(); return; }
      clearTimeout(timer);
      setPhase('scanning');
      timer = setTimeout(() => fail('No VIN barcode found after 30 seconds. Move closer, avoid glare and keep the whole barcode in view, then retry or use Take Photo. For printed VIN letters, use a VIN plate photo or type the VIN.'), BARCODE_TIMEOUT_MS);
    } catch (error) {
      fail(cameraError(error));
    }
  }

  async function takePhoto() {
    if (capturing.current || phase !== 'scanning') return;
    const element = video.current;
    if (!element || element.readyState < 2 || !element.videoWidth || !element.videoHeight) {
      setMessage('The camera is still getting ready. Wait for a clear picture, then tap Take Photo.');
      return;
    }
    capturing.current = true;
    const request = ++captureGeneration.current;
    let canvas: HTMLCanvasElement | undefined;
    try {
      const scale = Math.min(1, 1600 / Math.max(element.videoWidth, element.videoHeight));
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(element.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(element.videoHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser could not capture the camera frame. Retake the photo or type the VIN.');
      context.drawImage(element, 0, 0, canvas.width, canvas.height);
      let image = canvas.toDataURL('image/jpeg', 0.88);
      if (image.length > MAX_IMAGE_CHARS) image = canvas.toDataURL('image/jpeg', 0.68);
      if (image.length > MAX_IMAGE_CHARS) image = canvas.toDataURL('image/jpeg', 0.5);
      if (image.length > MAX_IMAGE_CHARS) throw new Error('The captured photo is too large to read. Move closer to the VIN and retake it, or type the VIN.');

      // Stop live detection before recognition so a shutter tap has exactly one result.
      release.current();
      setCapturedImage(image);
      setCaptured('');
      setMessage('');
      setPhase('reading');

      let value: string | null = null;
      let source: 'barcode' | 'ocr' = 'barcode';
      try {
        const result = (await vinBarcodeReader()).decodeFromCanvas(canvas);
        value = scannedValue(result.getText());
      } catch {
        // A dash plate has printed letters rather than a barcode; try the existing OCR reader next.
      }
      if (!value && callbacks.current.onPhoto) {
        source = 'ocr';
        const raw = await callbacks.current.onPhoto(image);
        if (raw) value = vinFromScan(raw);
      }
      if (request !== captureGeneration.current) return;
      if (!value) {
        setPhase('error');
        setMessage('No VIN could be read in this photo. Retake Photo closer with the whole VIN visible and no glare, or type the VIN manually.');
        return;
      }
      setCaptured(value);
      setPhase('captured');
      callbacks.current.onScan(value, source);
    } catch (error) {
      if (request !== captureGeneration.current) return;
      release.current();
      setPhase('error');
      setMessage(error instanceof Error ? error.message : 'The photo could not be read. Retake Photo or type the VIN manually.');
    } finally {
      if (request === captureGeneration.current) capturing.current = false;
    }
  }

  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (autoStart) void startRef.current(); // mounted only by a Start Scan click
    const pause = () => {
      captureGeneration.current++;
      capturing.current = false;
      release.current();
      setCapturedImage('');
      setPhase('idle');
      setMessage('Camera stopped. Start Scan to resume.');
    };
    const hidden = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', pause);
    return () => {
      captureGeneration.current++;
      release.current();
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', pause);
    };
  }, [autoStart]);

  const active = phase === 'starting' || phase === 'scanning';
  const cancel = () => {
    captureGeneration.current++;
    capturing.current = false;
    release.current();
    setPhase('idle');
    setMessage('');
    if (callbacks.current.onCancel) callbacks.current.onCancel();
    else callbacks.current.onScan('');
  };
  const stop = () => {
    captureGeneration.current++;
    capturing.current = false;
    release.current();
    setCapturedImage('');
    setPhase('idle');
    setMessage('Camera stopped.');
  };

  return <div className="space-y-3">
    {!active && phase !== 'reading' && <Button className="h-14 w-full text-lg" onClick={() => void start()}>
      {capturedImage ? <RotateCcw /> : <ScanLine />}{capturedImage ? 'Retake Photo' : phase === 'error' ? 'Retry scan' : 'Start Scan'}
    </Button>}
    <div className={active ? 'relative' : 'hidden'}>
      <video ref={video} autoPlay muted playsInline className="h-[42dvh] max-h-96 min-h-52 w-full rounded-md bg-muted object-contain" aria-label="QR and VIN camera preview" />
      {imageRect && <div data-camera-guide className="pointer-events-none absolute rounded border-2 border-primary" style={{ left: imageRect.left + imageRect.width * 0.08, top: imageRect.top + imageRect.height * 0.25, width: imageRect.width * 0.84, height: imageRect.height * 0.5 }} />}
    </div>
    {capturedImage && !active && <img src={capturedImage} alt="Captured VIN photo" className="max-h-80 w-full rounded-md bg-muted object-contain" />}
    {phase === 'scanning' && <Button type="button" className="h-16 min-h-16 w-full text-xl font-bold" onClick={() => void takePhoto()} disabled={capturing.current}>
      <Camera className="size-6" />Take Photo
    </Button>}
    {phase === 'reading' && <Button type="button" className="h-16 min-h-16 w-full text-xl font-bold" disabled>
      <Loader2 className="size-6 animate-spin" />Reading VIN…
    </Button>}
    <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
      {(phase === 'starting' || phase === 'reading') && <Loader2 className="size-4 animate-spin" />}
      {phase === 'starting' ? 'Starting camera… Allow camera access when asked.' : phase === 'scanning' ? 'Scanning automatically, or tap Take Photo once to read this frame now.' : phase === 'reading' ? 'Reading VIN…' : phase === 'captured' ? `Captured: ${captured}` : 'Scan the VIN barcode on the driver door-jamb label.'}
    </p>
    <p className="text-sm text-muted-foreground">Live scanning and Take Photo read barcodes{vinOnly ? '' : ' and vehicle QR codes'}. For letters on the dash plate, use {vinOnly ? 'Dash VIN plate photo' : 'Photograph / upload window sticker'}, or type the VIN.</p>
    {message && <p role={phase === 'error' ? 'alert' : 'status'} className="text-sm text-destructive">{message}</p>}
    <div className="flex flex-wrap gap-2">
      {active && <Button variant="outline" onClick={stop}><CameraOff />Stop camera</Button>}
      {onPlatePhoto && phase !== 'reading' && <Button variant="outline" onClick={() => { stop(); onPlatePhoto(); }}><Camera />Printed VIN photo</Button>}
      {onCancel && phase !== 'reading' && <Button variant="outline" onClick={cancel}><Keyboard />Type VIN / go back</Button>}
    </div>
  </div>;
}
