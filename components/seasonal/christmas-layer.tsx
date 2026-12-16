'use client';

import { useCallback, useEffect, useRef } from 'react';
import { createSnowEngine, type SnowEngine } from './snow-engine';
import { ReindeerFlight, type ReindeerHandle } from './reindeer';
import { useReducedMotion } from './season';

/** Clicks on these go to the app, never to the snow. */
const INTERACTIVE = 'a, button, input, textarea, select, label, summary, [role], [contenteditable], [tabindex]';

/**
 * The moving part of the Christmas effects: falling snow over the whole screen and the reindeer
 * flight. Loaded lazily by <Festive />. It sits under dialogs and menus (z-40), takes no pointer
 * events, and reads clicks from the window: a click on the flying team makes them hop and wave,
 * a click on empty page background throws a puff of snow. Clicks on controls are left alone.
 */
export default function ChristmasLayer() {
  const reduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<SnowEngine | null>(null);
  const deer = useRef<ReindeerHandle>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const e = createSnowEngine(canvas, { reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
    engine.current = e;
    return () => {
      e.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => engine.current?.setReduced(reduced), [reduced]);

  useEffect(() => {
    if (reduced) return;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      if (e.target.closest(INTERACTIVE)) return;
      if (deer.current?.cheer(e.clientX, e.clientY)) return;
      // Only bare page background: not text someone may be selecting, not the sidebar.
      const main = e.target.closest('main');
      if (!main) return;
      const ownText = Array.from(e.target.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (ownText) return;
      engine.current?.puff(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', onDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onDown);
  }, [reduced]);

  const trail = useCallback((x: number, y: number) => engine.current?.sparkle(x, y, 2), []);
  const burst = useCallback((x: number, y: number) => {
    engine.current?.sparkle(x, y, 26);
    engine.current?.puff(x, y);
  }, []);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-40 size-full" />
      {!reduced && <ReindeerFlight ref={deer} onTrail={trail} onBurst={burst} />}
    </>
  );
}
