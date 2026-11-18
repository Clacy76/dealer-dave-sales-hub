import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { DashboardClock } from './DashboardClock';

afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('dashboard current date', () => {
  it('uses current November 18 date rather than a stale November 16 date and advances with time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T22:50:00Z'));
    render(<DashboardClock />);
    expect(screen.getByLabelText('Current date and time').getAttribute('datetime')).toBe('2026-11-18T22:50:00.000Z');
    act(() => { vi.advanceTimersByTime(60000); });
    expect(screen.getByLabelText('Current date and time').getAttribute('datetime')).toBe('2026-11-18T22:51:00.000Z');
  });
});