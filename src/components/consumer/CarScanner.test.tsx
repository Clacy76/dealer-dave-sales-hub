import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BARCODE_TIMEOUT_MS, CAMERA_START_TIMEOUT_MS, CarScanner } from './CarScanner';

const scanner = vi.hoisted(() => ({ decode: vi.fn(), decodeCanvas: vi.fn(), stop: vi.fn() }));
vi.mock('@zxing/browser', () => ({ BrowserMultiFormatReader: class { decodeFromStream = scanner.decode; decodeFromCanvas = scanner.decodeCanvas; } }));
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
function media(getUserMedia: ReturnType<typeof vi.fn>) { Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } }); }

beforeEach(() => { Object.defineProperty(window, 'isSecureContext', {configurable: true, value: true}); scanner.stop.mockReset(); scanner.decode.mockReset(); scanner.decodeCanvas.mockReset(); scanner.decode.mockResolvedValue({ stop: scanner.stop }); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices); else Reflect.deleteProperty(navigator, 'mediaDevices'); });
function readyFrame(width = 1280, height = 720) {
  const context = { drawImage: vi.fn(), translate: vi.fn(), rotate: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const dataUrl = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,Y2FwdHVyZWQ=');
  const element = screen.getByLabelText('QR and VIN camera preview');
  Object.defineProperties(element, { readyState: { configurable: true, value: 4 }, videoWidth: { configurable: true, value: width }, videoHeight: { configurable: true, value: height } });
  return { context, dataUrl, element };
}
describe('camera lifecycle', () => {
  it('requests only environment-facing video and stops every track on unmount', async () => {
    const stops = [vi.fn(), vi.fn()]; const getUserMedia = vi.fn().mockResolvedValue({ getVideoTracks: () => [], getTracks: () => stops.map(stop => ({ stop })) }); media(getUserMedia);
    const view = render(<CarScanner autoStart onScan={vi.fn()} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
    view.unmount(); expect(scanner.stop).toHaveBeenCalled(); for (const stop of stops) expect(stop).toHaveBeenCalled();
  });
  it('stops a permission request resolving after unmount without starting the reader', async () => {
    const stop = vi.fn(); let finish: ((s: unknown) => void) | undefined;
    media(vi.fn(() => new Promise(resolve => { finish = resolve; })));
    const view = render(<CarScanner autoStart onScan={vi.fn()} />); view.unmount();
    await act(async () => { finish?.({ getVideoTracks: () => [], getTracks: () => [{ stop }] }); });
    expect(stop).toHaveBeenCalled(); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('stops the reader if reader setup completes after unmount', async () => {
    const stop = vi.fn(); let finish: ((s: unknown) => void) | undefined;
    scanner.decode.mockImplementation(() => new Promise(resolve => { finish = resolve; })); media(vi.fn().mockResolvedValue({ getVideoTracks: () => [], getTracks: () => [{ stop }] }));
    const view = render(<CarScanner autoStart onScan={vi.fn()} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalled()); view.unmount();
    await act(async () => { finish?.({ stop: scanner.stop }); }); expect(scanner.stop).toHaveBeenCalled(); expect(stop).toHaveBeenCalled();
  });
  it('stops camera and reader on a successful scan', async () => {
    const trackStop = vi.fn(), onScan = vi.fn(); media(vi.fn().mockResolvedValue({ getVideoTracks: () => [], getTracks: () => [{ stop: trackStop }] }));
    render(<CarScanner autoStart onScan={onScan} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalled());
    const callback = scanner.decode.mock.calls[0]?.[2];
    act(() => callback?.({ getText: () => '1HGCM82633A004352' }, undefined, { stop: scanner.stop }));
    act(() => callback?.({ getText: () => '1HGCM82633A004352' }, undefined, { stop: scanner.stop }));
    expect(onScan).toHaveBeenCalledOnce(); expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352'); expect(scanner.stop).toHaveBeenCalled(); expect(trackStop).toHaveBeenCalled();
  });
  it('shows permission denial and preserves manual/upload fallback', async () => {
    media(vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))); render(<CarScanner autoStart onScan={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('type the VIN or upload'); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('releases tracks when reader setup fails', async () => {
    const stop = vi.fn(); media(vi.fn().mockResolvedValue({ getVideoTracks: () => [], getTracks: () => [{ stop }] })); scanner.decode.mockRejectedValue(new Error('Reader unavailable'));
    render(<CarScanner autoStart onScan={vi.fn()} />); await screen.findByRole('alert'); expect(stop).toHaveBeenCalled();
  });

  it('does not request camera until Start Scan is clicked', async () => {
    const request = vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}); media(request);
    render(<CarScanner onScan={vi.fn()} />); expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Start Scan'}));
    expect(request).toHaveBeenCalledOnce(); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
  });
  it('fails closed for unsupported camera API without initializing decoder', async () => {
    Reflect.deleteProperty(navigator, 'mediaDevices'); render(<CarScanner autoStart onScan={vi.fn()} />);
    await screen.findByRole('alert'); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('retries permission denial with a new camera request', async () => {
    const request = vi.fn().mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError')).mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}); media(request);
    render(<CarScanner autoStart onScan={vi.fn()} />); await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', {name: 'Retry scan'})); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('expires a permission request and stops its late-arriving stream', async () => {
    vi.useFakeTimers(); const stop = vi.fn(); let finish: ((s: unknown) => void) | undefined;
    media(vi.fn(() => new Promise(resolve => {finish = resolve;})));
    render(<CarScanner autoStart onScan={vi.fn()} />);
    await act(async () => {vi.advanceTimersByTime(CAMERA_START_TIMEOUT_MS); finish?.({getVideoTracks: () => [], getTracks: () => [{stop}]});});
    expect(stop).toHaveBeenCalled(); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('expires continuous detection and stops decoder and camera', async () => {
    const stop = vi.fn(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => [{stop}]}));
    render(<CarScanner autoStart onScan={vi.fn()} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    vi.useFakeTimers(); // restart under the fake clock
    fireEvent.click(screen.getByRole('button', {name: 'Stop camera'})); fireEvent.click(screen.getByRole('button', {name: 'Start Scan'}));
    await act(async () => {});
    await act(async () => {vi.advanceTimersByTime(BARCODE_TIMEOUT_MS);});
    expect(stop).toHaveBeenCalled(); expect(scanner.stop).toHaveBeenCalled(); expect(screen.getByRole('button', {name: 'Retry scan'})).toBeEnabled();
  });
  it('ignores unrelated barcodes and normalizes prefixed VIN before emitting once', async () => {
    const onScan = vi.fn(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={onScan} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    const cb = scanner.decode.mock.calls[0]?.[2];
    act(() => cb?.({getText: () => 'PART123'}, undefined, {stop: scanner.stop})); expect(onScan).not.toHaveBeenCalled();
    act(() => cb?.({getText: () => 'I1HGCM82633A004352'}, undefined, {stop: scanner.stop})); expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352');
  });
  it('accepts a Code 39 VIN with its matching checksum and emits only the 17-character VIN', async () => {
    const onScan = vi.fn(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={onScan} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    const cb = scanner.decode.mock.calls[0]?.[2];
    act(() => cb?.({getText: () => '1HGCM82633A004352S'}, undefined, {stop: scanner.stop}));
    expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352');
  });
  it('manual fallback immediately releases camera and suppresses late results', async () => {
    const stop = vi.fn(), onScan = vi.fn(), onCancel = vi.fn(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => [{stop}]}));
    render(<CarScanner autoStart onScan={onScan} onCancel={onCancel} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', {name: 'Type VIN / go back'}));
    act(() => scanner.decode.mock.calls[0]?.[2]?.({getText: () => '1HGCM82633A004352'}, undefined, {stop: scanner.stop}));
    expect(stop).toHaveBeenCalled(); expect(scanner.stop).toHaveBeenCalled(); expect(onCancel).toHaveBeenCalledOnce(); expect(onScan).not.toHaveBeenCalled();
  });
  it('releases camera when the PWA/page is hidden', async () => {
    const stop = vi.fn(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => [{stop}]}));
    render(<CarScanner autoStart onScan={vi.fn()} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    act(() => window.dispatchEvent(new Event('pagehide'))); expect(stop).toHaveBeenCalled(); expect(scanner.stop).toHaveBeenCalled();
  });
});

describe('one-tap photo capture', () => {
  it('captures the current frame at usable resolution and immediately recognizes it once', async () => {
    const stop = vi.fn(), onScan = vi.fn();
    media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => [{stop}]}));
    render(<CarScanner autoStart vinOnly onScan={onScan} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    const { context, element } = readyFrame();
    scanner.decodeCanvas.mockReturnValue({getText: () => '1HGCM82633A004352'});

    const shutter = screen.getByRole('button', {name: 'Take Photo'});
    fireEvent.click(shutter); fireEvent.click(shutter);

    await waitFor(() => expect(onScan).toHaveBeenCalledOnce());
    expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352', 'barcode');
    expect(scanner.decodeCanvas).toHaveBeenCalledOnce();
    const canvas = scanner.decodeCanvas.mock.calls[0]?.[0] as HTMLCanvasElement;
    expect(canvas.width).toBe(1280); expect(canvas.height).toBe(720);
    expect(context.drawImage).toHaveBeenCalledWith(element, 0, 0, 1280, 720);
    expect(stop).toHaveBeenCalled(); expect(scanner.stop).toHaveBeenCalled();
  });

  it('passes the captured JPEG to the existing image reader when no barcode is found', async () => {
    const onScan = vi.fn(), onPhoto = vi.fn().mockResolvedValue('1HGCM82633A004352');
    media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={onScan} onPhoto={onPhoto} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    readyFrame(); scanner.decodeCanvas.mockImplementation(() => {throw new Error('No barcode');});

    fireEvent.click(screen.getByRole('button', {name: 'Take Photo'}));
    expect(await screen.findByRole('button', {name: 'Reading VIN…'})).toBeDisabled();
    await waitFor(() => expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352', 'ocr'));
    expect(onPhoto).toHaveBeenCalledOnce();
    expect(onPhoto).toHaveBeenCalledWith('data:image/jpeg;base64,Y2FwdHVyZWQ=');
  });

  it('keeps an unreadable photo available for Retake Photo and manual entry without duplicate reads', async () => {
    let finish: ((value: string | null) => void) | undefined;
    const onPhoto = vi.fn(() => new Promise<string | null>(resolve => {finish = resolve;})), onScan = vi.fn(), onCancel = vi.fn();
    media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={onScan} onPhoto={onPhoto} onCancel={onCancel} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    readyFrame(); scanner.decodeCanvas.mockImplementation(() => {throw new Error('No barcode');});

    const shutter = screen.getByRole('button', {name: 'Take Photo'});
    fireEvent.click(shutter); fireEvent.click(shutter);
    await waitFor(() => expect(onPhoto).toHaveBeenCalledOnce());
    await act(async () => {finish?.(null);});

    expect(await screen.findByRole('alert')).toHaveTextContent('No VIN could be read');
    expect(screen.getByAltText('Captured VIN photo')).toHaveAttribute('src', 'data:image/jpeg;base64,Y2FwdHVyZWQ=');
    expect(onScan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Type VIN / go back'}));
    expect(onCancel).toHaveBeenCalledOnce();

    // A new mounted scanner can retake after an unreadable capture.
    cleanup(); media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={onScan} onPhoto={onPhoto} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledTimes(2));
  });

  it('retakes from the unreadable state in the same scanner', async () => {
    const onPhoto = vi.fn().mockResolvedValue(null);
    media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={vi.fn()} onPhoto={onPhoto} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    readyFrame(); scanner.decodeCanvas.mockImplementation(() => {throw new Error('No barcode');});
    fireEvent.click(screen.getByRole('button', {name: 'Take Photo'}));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', {name: 'Retake Photo'}));
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledTimes(2));
    expect(screen.queryByAltText('Captured VIN photo')).toBeNull();
    expect(screen.getByRole('button', {name: 'Take Photo'})).toBeEnabled();
  });

  it('does not recognize a frame before camera metadata is ready', async () => {
    media(vi.fn().mockResolvedValue({getVideoTracks: () => [], getTracks: () => []}));
    render(<CarScanner autoStart vinOnly onScan={vi.fn()} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    const element = screen.getByLabelText('QR and VIN camera preview');
    Object.defineProperties(element, {readyState: {configurable: true, value: 0}, videoWidth: {configurable: true, value: 0}, videoHeight: {configurable: true, value: 0}});

    fireEvent.click(screen.getByRole('button', {name: 'Take Photo'}));
    expect(screen.getByText('The camera is still getting ready. Wait for a clear picture, then tap Take Photo.')).toBeVisible();
    expect(scanner.decodeCanvas).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: 'Take Photo'})).toBeEnabled();
  });
});