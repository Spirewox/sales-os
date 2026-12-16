/**
 * The Christmas snow: one full-screen canvas and one animation loop for the falling flakes,
 * the wind, the push away from the pointer, click puffs and the reindeer's sparkle trail.
 *
 * Kept cheap so it stays smooth on shop laptops and phones:
 * - flakes are stamped from small pre-drawn sprites, never drawn shape by shape each frame;
 * - motion is time-based, so it runs at the same speed at 30, 60 or 120 frames a second;
 * - the loop stops while the tab is hidden, and sheds flakes if frames start running slow;
 * - with reduced motion it draws one still frame and never animates.
 * Colours come from the theme tokens and follow light and dark.
 */

type Flake = {
  x: number;
  y: number;
  depth: number; // 0 back, 1 front
  sprite: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  ix: number; // push from the pointer or a puff, decays
  iy: number;
  rot: number;
  spin: number;
  alpha: number;
};

type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; kind: 'puff' | 'spark' };

export type SnowEngine = {
  puff: (x: number, y: number) => void;
  sparkle: (x: number, y: number, count?: number) => void;
  setReduced: (reduced: boolean) => void;
  destroy: () => void;
};

const SIZES = [1.1, 1.7, 2.4, 3.2];
const CRYSTAL = SIZES.length; // sprite index of the six-armed flake
const PUSH_RADIUS = 110;
const MAX_BITS = 260;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function token(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function createSnowEngine(canvas: HTMLCanvasElement, options: { reduced: boolean }): SnowEngine {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return { puff() {}, sparkle() {}, setReduced() {}, destroy() {} };
  const g = ctx;

  let reduced = options.reduced;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let flakes: Flake[] = [];
  let bits: Bit[] = [];
  let sprites: HTMLCanvasElement[] = [];
  let spark = '';
  let raf = 0;
  let last = 0;
  let time = 0;
  let wind = 0;
  let windTarget = 6;
  let windNext = 0;
  let budget = 1; // share of flakes kept; drops if the device struggles
  let slowFrames = 0;
  const pointer = { x: -9999, y: -9999, active: false };

  // ---- sprites -------------------------------------------------------------------------------
  function buildSprites() {
    const dark = document.documentElement.classList.contains('dark');
    const fill = dark ? token('--foreground') : token('--card');
    const rim = token('--muted-foreground');
    spark = token('--brand-yellow');
    const make = (box: number, draw: (c: CanvasRenderingContext2D, mid: number) => void) => {
      const s = document.createElement('canvas');
      s.width = s.height = Math.ceil(box * dpr);
      const c = s.getContext('2d');
      if (c) {
        c.scale(dpr, dpr);
        draw(c, box / 2);
      }
      return s;
    };
    const dot = (c: CanvasRenderingContext2D, m: number, r: number, alpha: number) => {
      c.globalAlpha = alpha;
      c.beginPath();
      c.arc(m, m, r, 0, Math.PI * 2);
      c.fill();
    };
    sprites = SIZES.map((r) =>
      make(r * 2 + 10, (c, m) => {
        if (dark) {
          c.fillStyle = fill;
          dot(c, m, r + 1.4, 0.3);
        } else {
          // A soft grey glow under a white flake, so it reads on the light background.
          c.filter = 'blur(1.4px)';
          c.fillStyle = rim;
          dot(c, m, r + 0.6, 0.45);
          c.filter = 'none';
          c.fillStyle = fill;
        }
        dot(c, m, r, 1);
      }),
    );
    sprites[CRYSTAL] = make(20, (c, m) => {
      const arms = (width: number, colour: string, alpha: number) => {
        c.strokeStyle = colour;
        c.globalAlpha = alpha;
        c.lineWidth = width;
        c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          c.beginPath();
          c.moveTo(m, m);
          c.lineTo(m + cos * 7.5, m + sin * 7.5);
          // the little branches on each arm
          const bx = m + cos * 4.6;
          const by = m + sin * 4.6;
          for (const t of [-0.75, 0.75]) {
            c.moveTo(bx, by);
            c.lineTo(bx + Math.cos(a + t) * 2.4, by + Math.sin(a + t) * 2.4);
          }
          c.stroke();
        }
      };
      if (!dark) {
        c.filter = 'blur(1px)';
        arms(2.2, rim, 0.4);
        c.filter = 'none';
      }
      arms(1.2, fill, 0.95);
    });
  }

  // ---- flakes --------------------------------------------------------------------------------
  function newFlake(y?: number): Flake {
    const depth = Math.random() ** 1.4; // more small far flakes than big near ones
    const crystal = depth > 0.82 && Math.random() < 0.35;
    return {
      x: rand(-20, w + 20),
      y: y ?? rand(-h, 0),
      depth,
      sprite: crystal ? CRYSTAL : Math.min(SIZES.length - 1, Math.floor(depth * SIZES.length)),
      speed: 16 + depth * 46 + rand(-4, 4),
      swayAmp: 6 + depth * 16,
      swayFreq: rand(0.4, 1.1),
      phase: rand(0, Math.PI * 2),
      ix: 0,
      iy: 0,
      rot: rand(0, Math.PI * 2),
      spin: rand(-0.6, 0.6),
      alpha: 0.4 + depth * 0.55,
    };
  }

  function targetCount() {
    const base = Math.max(40, Math.min(160, Math.round((w * h) / 9000)));
    return Math.max(16, Math.round(base * budget * (reduced ? 0.45 : 1)));
  }

  function fitFlakes() {
    const n = targetCount();
    if (flakes.length > n) flakes.length = n;
    while (flakes.length < n) flakes.push(newFlake(rand(-10, h)));
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildSprites();
    fitFlakes();
    if (reduced) draw();
  }

  // ---- loop ----------------------------------------------------------------------------------
  function step(dt: number) {
    time += dt;
    if (time > windNext) {
      windTarget = rand(-12, 24);
      windNext = time + rand(5, 11);
    }
    wind += (windTarget - wind) * Math.min(1, dt * 0.4);
    const decay = Math.exp(-dt * 2.2);

    for (const f of flakes) {
      if (pointer.active) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < PUSH_RADIUS * PUSH_RADIUS && d2 > 1) {
          const d = Math.sqrt(d2);
          const k = (1 - d / PUSH_RADIUS) ** 2 * 420 * (0.4 + f.depth) * dt;
          f.ix += (dx / d) * k;
          f.iy += (dy / d) * k;
        }
      }
      f.ix *= decay;
      f.iy *= decay;
      const sway = Math.cos(f.phase + time * f.swayFreq) * f.swayAmp;
      f.x += (wind * (0.35 + f.depth * 0.65) + sway * 0.6 + f.ix) * dt;
      f.y += (f.speed + f.iy) * dt;
      f.rot += f.spin * dt;
      if (f.y > h + 12) Object.assign(f, newFlake(rand(-30, -8)));
      else if (f.x > w + 24) f.x = -20;
      else if (f.x < -24) f.x = w + 20;
    }

    for (const b of bits) {
      b.life -= dt;
      if (b.kind === 'puff') {
        b.vy += 70 * dt;
        b.vx *= Math.exp(-dt * 2.6);
        b.vy *= Math.exp(-dt * 1.2);
      } else {
        b.vy += 18 * dt;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    if (bits.length) bits = bits.filter((b) => b.life > 0);
  }

  function draw() {
    g.clearRect(0, 0, w, h);
    for (const f of flakes) {
      const s = sprites[f.sprite];
      if (!s) continue;
      const size = s.width / dpr;
      g.globalAlpha = f.alpha;
      if (f.sprite === CRYSTAL) {
        g.save();
        g.translate(f.x, f.y);
        g.rotate(f.rot);
        g.drawImage(s, -size / 2, -size / 2, size, size);
        g.restore();
      } else {
        g.drawImage(s, f.x - size / 2, f.y - size / 2, size, size);
      }
    }
    for (const b of bits) {
      const t = Math.max(0, b.life / b.max);
      if (b.kind === 'puff') {
        const s = sprites[b.size];
        if (!s) continue;
        const size = s.width / dpr;
        g.globalAlpha = t * 0.95;
        g.drawImage(s, b.x - size / 2, b.y - size / 2, size, size);
      } else {
        // a four-point twinkle
        const r = b.size * (0.4 + 0.6 * Math.sin(t * Math.PI));
        g.globalAlpha = t;
        g.strokeStyle = spark;
        g.lineWidth = 1.2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(b.x - r, b.y);
        g.lineTo(b.x + r, b.y);
        g.moveTo(b.x, b.y - r);
        g.lineTo(b.x, b.y + r);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const began = performance.now();
    step(dt);
    draw();
    // Shed flakes when the snow's own work keeps taking over 6 ms a frame (a slow device).
    // Gaps between frames are not used: a background or throttled tab has long gaps but is not slow.
    const cost = performance.now() - began;
    slowFrames = cost > 6 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 60 && budget > 0.4) {
      budget *= 0.75;
      slowFrames = 0;
      fitFlakes();
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || reduced || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  // ---- inputs --------------------------------------------------------------------------------
  const onMove = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  };
  const onLeave = () => {
    pointer.active = false;
  };
  const onVisibility = () => (document.hidden ? stop() : start());
  const themeWatch = new MutationObserver(() => {
    buildSprites();
    if (reduced) draw();
  });

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  resize();
  start();

  return {
    puff(x, y) {
      if (reduced) return;
      const n = Math.min(18, MAX_BITS - bits.length);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(40, 150);
        const max = rand(0.7, 1.3);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: max, max, size: Math.floor(rand(0, 3)), kind: 'puff' });
      }
      // nudge the flakes nearby outward too
      for (const f of flakes) {
        const dx = f.x - x;
        const dy = f.y - y;
        const d = Math.hypot(dx, dy);
        if (d < 160 && d > 1) {
          const k = (1 - d / 160) * 160;
          f.ix += (dx / d) * k;
          f.iy += (dy / d) * k;
        }
      }
    },
    sparkle(x, y, count = 2) {
      if (reduced) return;
      const n = Math.min(count, MAX_BITS - bits.length);
      for (let i = 0; i < n; i++) {
        const max = rand(0.6, 1.2);
        bits.push({ x: x + rand(-6, 6), y: y + rand(-4, 4), vx: rand(-14, 14), vy: rand(-10, 16), life: max, max, size: rand(1.6, 3.6), kind: 'spark' });
      }
    },
    setReduced(next) {
      if (next === reduced) return;
      reduced = next;
      bits = [];
      fitFlakes();
      if (reduced) {
        stop();
        draw();
      } else {
        start();
      }
    },
    destroy() {
      stop();
      themeWatch.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      flakes = [];
      bits = [];
    },
  };
}
