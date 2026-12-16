import { useCallback, useEffect, useRef } from 'react';

/** A car's failed picture may ask for a fresh link at most this often, so a picture that is truly missing can never loop. */
export const RENEW_EVERY_MS = 5 * 60_000;
export function mayRenew(asked: Map<string, number>, token: string, now: number): boolean {
  const last = asked.get(token);
  if (last !== undefined && now - last < RENEW_EVERY_MS) return false;
  asked.set(token, now);
  return true;
}
/**
 * Customer photo links are short-lived. When a picture fails (an old link in a window left open), call the returned
 * function with that car's link code: failures in the same moment are batched into one `renew` call.
 */
export function usePhotoRenewal(renew: () => void): (token: string) => void {
  const asked = useRef(new Map<string, number>()), timer = useRef<ReturnType<typeof setTimeout> | null>(null), latest = useRef(renew);
  latest.current = renew;
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return useCallback((token: string) => {
    if (!mayRenew(asked.current, token, Date.now()) || timer.current) return;
    timer.current = setTimeout(() => { timer.current = null; latest.current(); }, 250);
  }, []);
}
