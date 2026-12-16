'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * When the Christmas effects run, and whether this browser has turned them off.
 *
 * The season is 1 December to 6 January, by the device's own calendar. NEXT_PUBLIC_FESTIVE can
 * force it: "on" shows the effects all year (handy for testing), "off" hides them, including
 * the menu switch.
 */

const STORAGE_KEY = 'fudfarmer_festive';
const CHANGE_EVENT = 'fudfarmer-festive-change';

/** Pages where staff need full focus and devices are weaker: no effects there. */
const QUIET_PATHS = ['/pos', '/kitchen'];

export function isChristmasSeason(now: Date = new Date()): boolean {
  const force = process.env.NEXT_PUBLIC_FESTIVE;
  if (force === 'on') return true;
  if (force === 'off') return false;
  const month = now.getMonth(); // 0 = January
  const day = now.getDate();
  return month === 11 || (month === 0 && day <= 6);
}

export function isQuietPath(pathname: string): boolean {
  return QUIET_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** The season, and this browser's on/off choice for the effects. Off on the server. */
export function useFestive() {
  const inSeason = isChristmasSeason();
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => false);
  const setEnabled = useCallback((on: boolean) => {
    try {
      if (on) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, 'off');
    } catch {
      /* storage blocked: the choice lasts until the page reloads */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { inSeason, enabled: inSeason && enabled, setEnabled };
}

/** Follows the device's reduced-motion setting. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => true,
  );
}
