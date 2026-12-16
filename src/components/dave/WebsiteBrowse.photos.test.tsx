import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fn = vi.hoisted(() => ({ websiteEmbedInventory: vi.fn() }));
vi.mock('@/lib/dave/website-embed.functions', () => fn);
vi.mock('@tanstack/react-start', () => ({ useServerFn: (f: unknown) => f }));
vi.mock('@/components/garage/Garage', () => ({ GarageButton: () => null, SaveToGarageButton: () => null }));
import { WebsiteBrowse } from './WebsiteBrowse';

const car = (n: string, photo: string | null) => ({ token: n.repeat(16), title: `Car ${n}`, vin: null, stock: null, price: 10000, mileage: 1, photo });
const page = (stamp: string, missing = false) => ({ vehicles: [car('a', `https://photos.test/a-${stamp}`), car('b', missing ? null : `https://photos.test/b-${stamp}`)], featured: null, total: 2, complete: true, liveVerified: false });
const src = (name: string) => screen.queryByRole('img', { name })?.getAttribute('src') ?? null;
const show = async () => { render(<WebsiteBrowse slug="hiline" dealer="Hi Line Motors" assistant="D.A.V.E." onTalk={() => {}} onChat={() => {}} />); await act(async () => { await vi.runAllTimersAsync(); }); };
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(300); });

beforeEach(() => { vi.useFakeTimers(); fn.websiteEmbedInventory.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('website car pictures in a window left open', () => {
  it('gets a fresh link for a picture that failed and leaves the working pictures alone', async () => {
    fn.websiteEmbedInventory.mockResolvedValueOnce(page('old')).mockResolvedValue(page('new'));
    await show();
    expect(src('Car a')).toBe('https://photos.test/a-old');
    fireEvent.error(screen.getByRole('img', { name: 'Car b' }));
    expect(src('Car b')).toBeNull();
    await settle();
    expect(src('Car b')).toBe('https://photos.test/b-new');
    expect(src('Car a')).toBe('https://photos.test/a-old');
    expect(fn.websiteEmbedInventory).toHaveBeenCalledTimes(2);
  });
  it('asks only once for a picture that keeps failing, and never shows another car in its place', async () => {
    fn.websiteEmbedInventory.mockResolvedValueOnce(page('old')).mockResolvedValue(page('new'));
    await show();
    fireEvent.error(screen.getByRole('img', { name: 'Car b' }));
    await settle();
    fireEvent.error(screen.getByRole('img', { name: 'Car b' }));
    await settle();
    expect(src('Car b')).toBeNull();
    expect(fn.websiteEmbedInventory).toHaveBeenCalledTimes(2);
  });
  it('keeps the no-photo note when the store has no approved picture any more', async () => {
    fn.websiteEmbedInventory.mockResolvedValueOnce(page('old')).mockResolvedValue(page('new', true));
    await show();
    fireEvent.error(screen.getByRole('img', { name: 'Car b' }));
    await settle();
    expect(src('Car b')).toBeNull();
    expect(src('Car a')).toBe('https://photos.test/a-old');
  });
});
