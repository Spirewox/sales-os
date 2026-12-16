'use client';

import { cn } from '@/lib/utils';

/**
 * The still Christmas decorations. Each is an aria-hidden drawing that takes no pointer events,
 * so it never covers a control for a click or a screen reader. Only the twinkle and sway move,
 * and those stop under reduced motion (see the festive-* classes in app/globals.css).
 */

const BULBS = ['fill-brand-red', 'fill-brand-yellow', 'fill-brand-green', 'fill-brand-teal'] as const;
const GLOWS = ['var(--brand-red)', 'var(--brand-yellow)', 'var(--brand-green)', 'var(--brand-teal)'] as const;
const SEGMENTS = 44; // enough to span a wide screen; the strip clips the rest

/** A string of fairy lights along the top of the page area. */
export function FairyLights({ className }: Readonly<{ className?: string }>) {
  return (
    <div aria-hidden className={cn('pointer-events-none flex h-7 overflow-hidden', className)}>
      <svg width="0" height="0" className="absolute">
        <defs>
          {GLOWS.map((c, i) => (
            <radialGradient key={c} id={`festive-glow-${i}`}>
              <stop offset="0" style={{ stopColor: c, stopOpacity: 0.55 }} />
              <stop offset="1" style={{ stopColor: c, stopOpacity: 0 }} />
            </radialGradient>
          ))}
        </defs>
      </svg>
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const c = i % BULBS.length;
        // The bulb is its own svg box, so its twinkle is a composited opacity fade, not a repaint.
        return (
          <div key={i} className="relative h-7 w-16 shrink-0">
            <svg viewBox="0 0 64 28" className="absolute inset-0 size-full overflow-visible">
              <path d="M0,3 Q32,13 64,3" className="fill-none stroke-foreground/25" strokeWidth="1" />
              <rect x="30.2" y="9.6" width="3.6" height="3.4" rx="0.8" className="fill-foreground/45" />
            </svg>
            <svg
              viewBox="22 8 18 18"
              className="festive-twinkle absolute top-2 left-5.5 size-4.5 overflow-visible"
              style={{ animationDelay: `${-((i * 1.37) % 3.4).toFixed(2)}s` }}
            >
              <circle cx="32" cy="17" r="9" fill={`url(#festive-glow-${c})`} />
              <ellipse cx="32" cy="17.5" rx="3" ry="4.4" className={BULBS[c]} />
              <ellipse cx="31" cy="16" rx="0.9" ry="1.6" className="fill-card opacity-60" />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

/** A soft drift of snow along the bottom edge of the page area. */
export function SnowDrift({ className }: Readonly<{ className?: string }>) {
  return (
    <svg aria-hidden viewBox="0 0 400 20" preserveAspectRatio="none" className={cn('pointer-events-none h-3 w-full md:h-4', className)}>
      <path
        d="M0,20 L0,11 C18,6 34,9 52,8 C76,6 92,12 116,10 C140,8 158,4 184,7 C210,10 226,12 252,9 C278,6 296,5 320,8 C344,11 362,9 380,7 C390,6 396,8 400,9 L400,20 Z"
        className="fill-card stroke-border dark:fill-foreground/85 dark:stroke-transparent"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Holly and two baubles hanging from the top of the sidebar, beside the logo. */
export function SidebarGarland({ className }: Readonly<{ className?: string }>) {
  return (
    <svg aria-hidden viewBox="0 0 56 44" className={cn('pointer-events-none h-11 w-14', className)}>
      <g className="festive-sway" style={{ animationDelay: '-1.3s' }}>
        <path d="M16,0 V22" className="stroke-foreground/30" strokeWidth="0.8" />
        <rect x="13.6" y="21" width="4.8" height="3" rx="0.8" className="fill-brand-yellow" />
        <circle cx="16" cy="30" r="6.5" className="fill-brand-red" />
        <path d="M10.5,29 Q16,32 21.5,29" className="fill-none stroke-card/50" strokeWidth="1" />
        <ellipse cx="13.6" cy="27.4" rx="1.5" ry="2.2" className="fill-card opacity-50" />
      </g>
      <g className="festive-sway" style={{ animationDuration: '5.4s' }}>
        <path d="M38,0 V12" className="stroke-foreground/30" strokeWidth="0.8" />
        <rect x="35.8" y="11" width="4.4" height="2.8" rx="0.8" className="fill-brand-yellow" />
        <circle cx="38" cy="19" r="5.6" className="fill-brand-green" />
        <ellipse cx="36" cy="16.8" rx="1.3" ry="1.9" className="fill-card opacity-50" />
      </g>
      {/* holly at the top */}
      <path d="M27,3 C22,-1 16,1 14,4 C17,4 18,6 17,8 C21,6 24,7 27,3 Z" className="fill-brand-green" />
      <path d="M27,3 C32,-1 38,1 40,4 C37,4 36,6 37,8 C33,6 30,7 27,3 Z" className="fill-brand-green" />
      <circle cx="25.5" cy="4.5" r="1.9" className="fill-brand-red" />
      <circle cx="28.8" cy="4.8" r="1.9" className="fill-brand-red" />
      <circle cx="27.2" cy="2" r="1.9" className="fill-brand-red" />
    </svg>
  );
}

/**
 * A Santa hat for Bola, drawn over the head of the 3D helper. The drawing is square so it can be
 * sized with a size-* class: Button shrinks any svg inside it that has no size-* class to an icon.
 */
export function SantaHat({ className }: Readonly<{ className?: string }>) {
  return (
    <svg aria-hidden viewBox="0 -10 40 40" className={cn('pointer-events-none', className)}>
      <path d="M5,22 C7,10 16,3 26,4 C31,5 34,10 35,16 L29,13 C27,17 27,20 28,22 Z" className="fill-brand-red" />
      <rect x="3" y="20" width="28" height="7" rx="3.5" className="fill-card stroke-foreground/15" strokeWidth="0.8" />
      <circle cx="35" cy="17" r="3.6" className="fill-card stroke-foreground/15" strokeWidth="0.8" />
    </svg>
  );
}
