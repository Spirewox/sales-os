'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { isQuietPath, useFestive } from './season';

export { FairyLights, SnowDrift, SidebarGarland, SantaHat } from './decorations';
export { useFestive } from './season';

// The canvas and flight code load only when the effects are on, after the page renders.
const ChristmasLayer = dynamic(() => import('./christmas-layer'), { ssr: false });

/** True when the Christmas effects should show on this page: in season, switched on, not POS or kitchen. */
export function useFestiveActive(): boolean {
  const pathname = usePathname();
  const { enabled } = useFestive();
  return enabled && !isQuietPath(pathname);
}

/** Mounts the snow and the reindeer while the effects are active. */
export function Festive() {
  return useFestiveActive() ? <ChristmasLayer /> : null;
}
