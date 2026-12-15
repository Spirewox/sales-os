'use client';

import { useEffect, useRef, useState } from 'react';
import type { BolaMood } from './bola-model';
import { BolaStill } from './bola-still';

/**
 * Bola in live 3D. three.js loads the first time Bola is shown, not with the page. Rendering
 * pauses while the tab is hidden or Bola is off screen, runs at most 30 frames a second, and
 * holds a still pose when the device asks for reduced motion. Without WebGL, the drawn still shows.
 */
export function BolaCanvas({ mood, className }: Readonly<{ mood: BolaMood; className?: string }>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef<{ mood: BolaMood; since: number }>({ mood, since: 0 });
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    moodRef.current = { mood, since: performance.now() / 1000 };
  }, [mood]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let frame = 0;
    let cleanup = () => {};
    (async () => {
      try {
        const T = await import('three');
        const { createBola } = await import('./bola-model');
        if (disposed) return;
        const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(30, 1, 0.1, 40);
        camera.position.set(0.6, 0.45, 6.6);
        camera.lookAt(0, -0.05, 0);
        scene.add(new T.HemisphereLight(0xfff6e8, 0x5a4a3a, 0.9));
        const key = new T.DirectionalLight(0xffffff, 1.6);
        key.position.set(3, 5, 5);
        scene.add(key);
        const rim = new T.DirectionalLight(0xbfe3ff, 0.9);
        rim.position.set(-4, 3, -5);
        scene.add(rim);
        const bola = createBola(T);
        bola.group.rotation.y = -0.35;
        const turn = new T.Group();
        turn.rotation.y = -0.35;
        turn.add(bola.group);
        scene.add(turn);

        const still = window.matchMedia('(prefers-reduced-motion: reduce)');
        const size = () => {
          const w = canvas.clientWidth || 96;
          const h = canvas.clientHeight || 120;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        size();
        const resize = new ResizeObserver(size);
        resize.observe(canvas);
        let visible = true;
        const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
        seen.observe(canvas);

        const start = performance.now() / 1000;
        let last = 0;
        const tick = (now: number) => {
          frame = requestAnimationFrame(tick);
          if (document.hidden || !visible || now - last < 33) return;
          last = now;
          const s = now / 1000 - start;
          const { mood: m, since } = moodRef.current;
          bola.update(m, now / 1000 - since, s, still.matches);
          renderer.render(scene, camera);
        };
        frame = requestAnimationFrame(tick);
        setReady(true);
        cleanup = () => {
          cancelAnimationFrame(frame);
          resize.disconnect();
          seen.disconnect();
          bola.dispose();
          renderer.dispose();
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => { disposed = true; cleanup(); };
  }, []);

  if (failed) return <BolaStill className={className} />;
  return (
    <span className={`relative block ${className ?? ''}`}>
      {!ready && <BolaStill className="absolute inset-0 size-full" />}
      <canvas ref={canvasRef} aria-hidden className="size-full" />
    </span>
  );
}
