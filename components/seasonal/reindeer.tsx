'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

/**
 * Santa's sleigh and two reindeer crossing the top of the screen now and then, leaving a sparkle
 * trail. The team never takes pointer events, so it cannot block a button it passes over:
 * the layer hit-tests clicks against it and calls cheer() when one lands on it.
 */

export type ReindeerHandle = {
  /** A click at (x, y): when it lands on the team, they hop and wave, and this returns true. */
  cheer: (x: number, y: number) => boolean;
};

type Props = Readonly<{
  ref?: Ref<ReindeerHandle>;
  onTrail: (x: number, y: number) => void;
  onBurst: (x: number, y: number) => void;
}>;

const FIRST_FLIGHT_MS = 7000;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function ReindeerFlight({ ref, onTrail, onBurst }: Props) {
  const [flight, setFlight] = useState<{ id: number; dir: 1 | -1 } | null>(null);
  const [greeting, setGreeting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const teamRef = useRef<SVGSVGElement>(null);
  const trailRef = useRef<SVGCircleElement>(null);
  const timer = useRef(0);

  const schedule = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(function launch() {
      // Wait for the tab to be in view: nobody should miss the flight.
      if (document.hidden) {
        timer.current = window.setTimeout(launch, 4000);
        return;
      }
      setFlight({ id: Date.now(), dir: Math.random() < 0.7 ? 1 : -1 });
    }, ms);
  }, []);

  useEffect(() => {
    schedule(FIRST_FLIGHT_MS);
    return () => window.clearTimeout(timer.current);
  }, [schedule]);

  // Fly across once, trailing sparkles, then book the next flight in 45 to 90 seconds.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!flight || !wrap) return;
    const vw = window.innerWidth;
    const width = wrap.offsetWidth;
    const top = window.innerHeight * rand(0.08, 0.2);
    const from = flight.dir === 1 ? -width - 24 : vw + 24;
    const to = flight.dir === 1 ? vw + 24 : -width - 24;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const x = from + (to - from) * t;
      const y = top + Math.sin(t * Math.PI * 2.5) * 14 - t * 30; // gentle swoops, slowly climbing
      frames.push({ transform: `translate3d(${x}px, ${y}px, 0)`, offset: t });
    }
    frames[0].opacity = 0;
    frames[1].opacity = 1;
    frames[7].opacity = 1;
    frames[8].opacity = 0;
    const anim = wrap.animate(frames, { duration: Math.max(11000, vw * 11), easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'both' });

    let last = 0;
    let raf = 0;
    const trail = (now: number) => {
      if (now - last > 55 && trailRef.current) {
        last = now;
        const r = trailRef.current.getBoundingClientRect();
        onTrail(r.left, r.top);
      }
      raf = requestAnimationFrame(trail);
    };
    raf = requestAnimationFrame(trail);

    anim.onfinish = () => {
      setFlight(null);
      setGreeting(false);
      schedule(rand(45000, 90000));
    };
    return () => {
      cancelAnimationFrame(raf);
      anim.onfinish = null;
      anim.cancel();
    };
  }, [flight, onTrail, schedule]);

  useImperativeHandle(
    ref,
    () => ({
      cheer(x, y) {
        const team = teamRef.current;
        if (!flight || !team) return false;
        const r = team.getBoundingClientRect();
        const pad = 12;
        if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return false;
        team.animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-38%) rotate(-4deg)', offset: 0.4 }, { transform: 'translateY(0)' }],
          { duration: 720, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        onBurst(r.left + r.width / 2, r.top + r.height / 2);
        setGreeting(true);
        return true;
      },
    }),
    [flight, onBurst],
  );

  if (!flight) return null;
  return (
    <div ref={wrapRef} aria-hidden className="pointer-events-none fixed top-0 left-0 z-40 select-none">
      {greeting && (
        <p className="absolute bottom-full left-1/2 mb-1 w-max -translate-x-1/2 rounded-xl border bg-card px-3 py-1.5 text-xs font-medium text-card-foreground shadow-md">
          Merry Christmas from all of us at Fudfarmer
        </p>
      )}
      <svg
        ref={teamRef}
        viewBox="0 0 240 70"
        className="h-auto w-44 opacity-90 sm:w-56"
      >
        {/* Flipped inside the drawing, so the hop's transform on the svg cannot undo it. */}
        <g transform={flight.dir === 1 ? undefined : 'matrix(-1 0 0 1 240 0)'}>
          <SleighTeam />
          <circle ref={trailRef} cx="6" cy="52" r="0.5" fill="none" />
        </g>
      </svg>
    </div>
  );
}

/** The drawing: silhouettes in the foreground colour, with brand red, green and gold accents. */
export function SleighTeam() {
  return (
    <g>
      {/* harness and reins */}
      <path d="M92,36 Q122,42 156,30 M166,30 Q188,35 208,27 M72,22 Q122,30 214,13" className="fill-none stroke-foreground/60" strokeWidth="1" />
      <Deer x={150} y={32} delay="-0.21s" />
      <Deer x={202} y={29} lead />
      {/* sleigh */}
      <path d="M10,56 Q3,56 6,49 M10,56 H92 Q103,56 100,45 Q98,39 93,42 M28,48 V56 M78,48 V56" className="fill-none stroke-brand-yellow" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M26,30 C21,18 30,9 38,12 C46,9 54,18 49,30 Z" className="fill-brand-green" />
      <path d="M34,12 L37,7 L40,12" className="fill-none stroke-brand-yellow" strokeWidth="1.2" />
      <path d="M56,30 C55,20 60,16 66,16 C72,16 75,21 74,30 Z" className="fill-foreground" />
      <circle cx="66" cy="12" r="4.6" className="fill-foreground" />
      <path d="M61,10 Q66,0 74,4 L78,9 Q71,6 71,10 Z" className="fill-brand-red" />
      <circle cx="78" cy="9" r="1.8" className="fill-card stroke-foreground/30" strokeWidth="0.6" />
      <path d="M18,48 L22,31 Q23,27 28,28 L62,30 Q72,31 80,28 Q90,25 92,34 L88,48 Z" className="fill-brand-red" />
      <path d="M21,39 L90,39" className="stroke-brand-yellow" strokeWidth="1.3" />
    </g>
  );
}

function Deer({ x, y, lead = false, delay }: Readonly<{ x: number; y: number; lead?: boolean; delay?: string }>) {
  const leg = (lx: number, d?: string) => (
    <path d={`M${lx},3 L${lx},16`} className="festive-leg fill-none stroke-foreground" strokeWidth="2.2" strokeLinecap="round" style={d ? { animationDelay: d } : undefined} />
  );
  const offset = (base: string | undefined, extra: number) => `${(parseFloat(base ?? '0') - extra).toFixed(2)}s`;
  return (
    <g transform={`translate(${x} ${y})`}>
      {leg(-10, delay)}
      {leg(-6, offset(delay, 0.21))}
      {leg(9, offset(delay, 0.21))}
      {leg(12, delay)}
      <path d="M-15,-2 C-15,-8 -6,-9 4,-8 C12,-7 16,-4 15,1 C14,6 6,7 -4,7 C-12,7 -15,4 -15,-2 Z" className="fill-foreground" />
      <path d="M8,-6 L15,-17 L20,-15 L15,-2 Z M14,-19 C17,-22 23,-21 27,-18 C29,-16 28,-14 25,-14 L18,-13 C15,-13 13,-16 14,-19 Z M15,-19 L11,-22 L15,-21 Z M-15,-4 L-19,-7 L-16,-1 Z" className="fill-foreground" />
      <path d="M16,-20 L13,-29 M14.5,-25 L10,-27 M13.8,-27.5 L12,-32 M18,-20 L20,-30 M19.2,-26 L23,-29 M19.6,-28 L18,-33" className="fill-none stroke-foreground" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="27.6" cy="-16.4" r={lead ? 2 : 1.4} className={lead ? 'fill-brand-red' : 'fill-foreground'} />
    </g>
  );
}
