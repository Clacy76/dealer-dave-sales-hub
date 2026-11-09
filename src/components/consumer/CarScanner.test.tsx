import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarScanner } from './CarScanner';

const scanner = vi.hoisted(() => ({ decode: vi.fn(), stop: vi.fn() }));
vi.mock('@zxing/browser', () => ({ BrowserMultiFormatReader: class { decodeFromStream = scanner.decode; } }));
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
function media(getUserMedia: ReturnType<typeof vi.fn>) { Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } }); }

beforeEach(() => { scanner.stop.mockReset(); scanner.decode.mockReset(); scanner.decode.mockResolvedValue({ stop: scanner.stop }); });
afterEach(() => { cleanup(); if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices); else Reflect.deleteProperty(navigator, 'mediaDevices'); });
describe('camera lifecycle', () => {
  it('requests only environment-facing video and stops every track on unmount', async () => {
    const stops = [vi.fn(), vi.fn()]; const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => stops.map(stop => ({ stop })) }); media(getUserMedia);
    const view = render(<CarScanner onScan={vi.fn()} />);
    await waitFor(() => expect(scanner.decode).toHaveBeenCalledOnce());
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    view.unmount(); expect(scanner.stop).toHaveBeenCalled(); for (const stop of stops) expect(stop).toHaveBeenCalled();
  });
  it('stops a permission request resolving after unmount without starting the reader', async () => {
    const stop = vi.fn(); let finish: ((s: unknown) => void) | undefined;
    media(vi.fn(() => new Promise(resolve => { finish = resolve; })));
    const view = render(<CarScanner onScan={vi.fn()} />); view.unmount();
    await act(async () => { finish?.({ getTracks: () => [{ stop }] }); });
    expect(stop).toHaveBeenCalled(); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('stops the reader if reader setup completes after unmount', async () => {
    const stop = vi.fn(); let finish: ((s: unknown) => void) | undefined;
    scanner.decode.mockImplementation(() => new Promise(resolve => { finish = resolve; })); media(vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }));
    const view = render(<CarScanner onScan={vi.fn()} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalled()); view.unmount();
    await act(async () => { finish?.({ stop: scanner.stop }); }); expect(scanner.stop).toHaveBeenCalled(); expect(stop).toHaveBeenCalled();
  });
  it('stops camera and reader on a successful scan', async () => {
    const trackStop = vi.fn(), onScan = vi.fn(); media(vi.fn().mockResolvedValue({ getTracks: () => [{ stop: trackStop }] }));
    render(<CarScanner onScan={onScan} />); await waitFor(() => expect(scanner.decode).toHaveBeenCalled());
    const callback = scanner.decode.mock.calls[0]?.[2];
    act(() => callback?.({ getText: () => '1HGCM82633A004352' }, undefined, { stop: scanner.stop }));
    expect(onScan).toHaveBeenCalledWith('1HGCM82633A004352'); expect(scanner.stop).toHaveBeenCalled(); expect(trackStop).toHaveBeenCalled();
  });
  it('shows permission denial and preserves manual/upload fallback', async () => {
    media(vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))); render(<CarScanner onScan={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Use manual VIN entry or upload'); expect(scanner.decode).not.toHaveBeenCalled();
  });
  it('releases tracks when reader setup fails', async () => {
    const stop = vi.fn(); media(vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] })); scanner.decode.mockRejectedValue(new Error('Reader unavailable'));
    render(<CarScanner onScan={vi.fn()} />); await screen.findByRole('alert'); expect(stop).toHaveBeenCalled();
  });
});