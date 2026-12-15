import type * as THREE_NS from 'three';

/**
 * Bola, the SalesOS assistant, as a 3D model built from smooth shapes: a round green head with a
 * curved glass face, a fila cap with a sprout, a dashiki with gold embroidery, coral beads,
 * sokoto trousers and sandals. Every pose is a real 3D pose, so she reads from any angle.
 *
 * three.js is passed in (it is loaded only when Bola first appears), so this file adds nothing
 * to a page until then.
 */

export type BolaMood =
  | 'idle' | 'wave' | 'listening' | 'thinking' | 'happy' | 'puzzled' | 'sleeping'
  | 'point' | 'dance' | 'clap' | 'walk';

type Three = typeof THREE_NS;
type Group = THREE_NS.Group;

/** Bola's own colours: a character, not UI, so they sit outside the theme tokens. Shared with the flat drawing. */
export const BOLA_COLORS = {
  green: 0x5fb83a, greenD: 0x3d7a1c, dash: 0xe0592b, gold: 0xf2b544, ink: 0x2c2c2a,
  coral: 0xe04848, fila: 0x5b4cc4, pants: 0x127a5e, sandal: 0x6b3d12, leaf: 0x6aa82a,
  glass: 0x14201a, glow: 0xd8f5a8, glowEmit: 0x9ad65a,
};
const C = BOLA_COLORS;

const POSE_KEYS = ['lz', 'lx', 'rz', 'rx', 'le', 're', 'lhx', 'rhx', 'lk', 'rk', 'y', 'tw', 'tilt', 'turn', 'hy', 'hx', 'look'] as const;
type Pose = Record<(typeof POSE_KEYS)[number], number>;
type Eyes = 'open' | 'happy' | 'closed';

export interface BolaModel {
  group: Group;
  /** Advance the animation. `t` is seconds since the mood started, `s` seconds since start. */
  update: (mood: BolaMood, t: number, s: number, still: boolean) => void;
  dispose: () => void;
}

export function createBola(T: Three): BolaModel {
  const geos: THREE_NS.BufferGeometry[] = [];
  const mats: THREE_NS.Material[] = [];
  const track = <G extends THREE_NS.BufferGeometry>(g: G) => { geos.push(g); return g; };
  const mat = (color: number, roughness = 0.5) => { const m = new T.MeshStandardMaterial({ color, roughness, metalness: 0 }); mats.push(m); return m; };
  const glowMat = new T.MeshStandardMaterial({ color: C.glow, emissive: C.glowEmit, emissiveIntensity: 0.9, roughness: 0.3 });
  mats.push(glowMat);
  const mesh = (g: THREE_NS.BufferGeometry, m: THREE_NS.Material) => new T.Mesh(track(g), m);
  const put = <O extends THREE_NS.Object3D>(p: THREE_NS.Object3D, o: O, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); p.add(o); return o; };
  const sphere = (r: number, c: number, rough?: number) => mesh(new T.SphereGeometry(r, 32, 22), mat(c, rough));
  const capsule = (r: number, l: number, c: number, rough?: number) => mesh(new T.CapsuleGeometry(r, l, 8, 20), mat(c, rough));
  const lathe = (pts: [number, number][], c: number, rough?: number, seg = 48) => mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg), mat(c, rough));
  const tube = (pts: [number, number, number][], r: number, c: number) =>
    mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 40, r, 8, false), mat(c, 0.35));
  const torus = (r: number, t: number, c: number, arc = Math.PI * 2, m?: THREE_NS.Material) => mesh(new T.TorusGeometry(r, t, 12, 48, arc), m ?? mat(c, 0.35));

  const group = new T.Group();
  const body = new T.Group();
  group.add(body);
  const torso = new T.Group();
  body.add(torso);

  // Dashiki: flared tunic, gold hem with beads, embroidered V down the chest.
  const tunic = lathe([[0, 0.58], [0.24, 0.57], [0.36, 0.5], [0.45, 0.3], [0.5, 0.05], [0.56, -0.22], [0.62, -0.42], [0.6, -0.47], [0, -0.47]], C.dash, 0.6);
  (tunic.material as THREE_NS.MeshStandardMaterial).side = T.DoubleSide;
  torso.add(tunic);
  const hem = put(torso, torus(0.61, 0.035, C.gold), 0, -0.43, 0);
  hem.rotation.x = Math.PI / 2;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    put(torso, sphere(0.028, i % 2 ? C.gold : C.ink, 0.3), Math.sin(a) * 0.6, -0.34, Math.cos(a) * 0.6);
  }
  torso.add(tube([[-0.24, 0.5, 0.31], [-0.13, 0.32, 0.43], [0, 0.14, 0.49], [0.13, 0.32, 0.43], [0.24, 0.5, 0.31]], 0.026, C.gold));
  torso.add(tube([[-0.2, 0.47, 0.33], [-0.1, 0.3, 0.44], [0, 0.19, 0.48], [0.1, 0.3, 0.44], [0.2, 0.47, 0.33]], 0.012, C.ink));
  [0.08, -0.02, -0.12].forEach((y, i) => put(torso, sphere(0.035 - i * 0.006, C.gold, 0.3), 0, y, 0.5 + i * 0.012));

  // Coral beads and neck.
  const beads = put(torso, new T.Group(), 0, 0.55, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    put(beads, sphere(0.042, C.coral, 0.25), Math.sin(a) * 0.27, -Math.abs(Math.cos(a / 2)) * 0.06, Math.cos(a) * 0.27);
  }
  put(torso, mesh(new T.CylinderGeometry(0.13, 0.16, 0.16, 24), mat(C.greenD)), 0, 0.62, 0);

  // Head: round, with a curved glass face and glowing eyes that change shape.
  const head = put(torso, new T.Group(), 0, 1.05, 0);
  put(head, sphere(0.53, C.green, 0.45)).scale.set(1.04, 0.96, 1);
  const glass = mesh(new T.SphereGeometry(0.545, 40, 28, Math.PI / 2 - 0.78, 1.56, Math.PI / 2 - 0.42, 0.8), (() => {
    const m = new T.MeshStandardMaterial({ color: C.glass, roughness: 0.12, metalness: 0.1 }); mats.push(m); return m;
  })());
  glass.scale.set(1.04, 0.96, 1);
  head.add(glass);
  const eyes: Record<Eyes, THREE_NS.Mesh[]> = { open: [], happy: [], closed: [] };
  for (const x of [-0.16, 0.16]) {
    const z = 0.555 - Math.abs(x) * 0.12;
    eyes.open.push(put(head, mesh(new T.CapsuleGeometry(0.045, 0.07, 6, 12), glowMat), x, 0.06, z));
    eyes.happy.push(put(head, torus(0.06, 0.02, 0, Math.PI, glowMat), x, 0.04, z));
    const closed = put(head, mesh(new T.CapsuleGeometry(0.018, 0.09, 6, 12), glowMat), x, 0.04, z);
    closed.rotation.z = Math.PI / 2;
    eyes.closed.push(closed);
  }
  const mouth = put(head, torus(0.075, 0.018, 0, Math.PI, glowMat), 0, -0.1, 0.555);
  mouth.rotation.z = Math.PI;

  // Fila cap, tilted, with a gold band and the sprout growing from the top.
  const fila = put(head, new T.Group(), 0.02, 0.36, -0.03);
  fila.rotation.set(-0.08, 0, -0.14);
  fila.add(lathe([[0, 0.27], [0.18, 0.26], [0.33, 0.21], [0.4, 0.1], [0.41, -0.02], [0.39, -0.06], [0, -0.06]], C.fila, 0.65));
  put(fila, torus(0.405, 0.028, C.gold), 0, -0.02, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    put(fila, sphere(0.022, C.gold, 0.3), Math.sin(a) * 0.385, 0.1, Math.cos(a) * 0.385);
  }
  const sprout = put(fila, new T.Group(), 0, 0.25, 0);
  sprout.add(tube([[0, 0, 0], [0.02, 0.1, 0], [-0.01, 0.2, 0.01], [0, 0.27, 0]], 0.025, C.greenD));
  const leafShape = new T.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.14, 0.13, 0.34, 0.02);
  leafShape.quadraticCurveTo(0.16, -0.09, 0, 0);
  const leafGeo = track(new T.ExtrudeGeometry(leafShape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 16 }));
  const leafMat = mat(C.leaf, 0.45);
  const leaves = [-1, 1].map((side) => {
    const g = put(sprout, new T.Group(), 0, 0.27, 0);
    const l = new T.Mesh(leafGeo, leafMat);
    l.rotation.set(-0.3, side < 0 ? Math.PI : 0, 0.35);
    g.add(l);
    return { g, side };
  });

  // Arms with bell sleeves and mitten hands; legs in sokoto trousers with sandals.
  const arm = (x: number) => {
    const sh = put(torso, new T.Group(), x, 0.42, 0);
    sh.add(lathe([[0, 0.02], [0.11, 0.02], [0.14, -0.12], [0.19, -0.3], [0.2, -0.37], [0.16, -0.385]], C.dash, 0.6, 32));
    put(sh, torus(0.19, 0.018, C.gold), 0, -0.36, 0).rotation.x = Math.PI / 2;
    const el = put(sh, new T.Group(), 0, -0.33, 0);
    put(el, capsule(0.072, 0.2, C.green), 0, -0.13, 0);
    const hand = put(el, new T.Group(), 0, -0.32, 0);
    put(hand, sphere(0.1, C.green)).scale.set(1, 1.1, 0.85);
    put(hand, sphere(0.042, C.green), x > 0 ? -0.08 : 0.08, 0.03, 0.05);
    return { sh, el };
  };
  const leg = (x: number) => {
    const sh = put(body, new T.Group(), x, -0.38, 0);
    put(sh, capsule(0.125, 0.26, C.pants, 0.6), 0, -0.22, 0);
    const el = put(sh, new T.Group(), 0, -0.45, 0);
    put(el, capsule(0.112, 0.24, C.pants, 0.6), 0, -0.2, 0);
    const foot = put(el, new T.Group(), 0, -0.44, 0.06);
    const sole = put(foot, capsule(0.1, 0.2, C.sandal, 0.6), 0, -0.02, 0);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.1, 1, 0.35);
    put(foot, sphere(0.1, C.green), 0, 0.04, 0.08).scale.set(1, 0.55, 1.3);
    put(foot, torus(0.1, 0.02, C.gold, Math.PI), 0, 0, 0.06);
    return { sh, el };
  };
  const arms = { l: arm(-0.5), r: arm(0.5) };
  const legs = { l: leg(-0.2), r: leg(0.2) };

  const cur: Pose = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as Pose;
  cur.lz = cur.rz = 0.16;
  let shown: Eyes | null = null;
  const showEyes = (e: Eyes) => {
    if (e === shown) return;
    (Object.keys(eyes) as Eyes[]).forEach((k) => eyes[k].forEach((m) => { m.visible = k === e; }));
    shown = e;
  };

  /** The pose a mood asks for at time t. Still: no repeating movement, the pose only. */
  function target(mood: BolaMood, t: number, s: number, still: boolean): { pose: Pose; eyes: Eyes } {
    const A = still ? 0 : 1;
    const g: Pose = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as Pose;
    g.lz = g.rz = 0.16;
    g.le = g.re = -0.25;
    g.y = Math.sin(s * 2) * 0.025 * A;
    g.hx = Math.sin(s * 2 + 1) * 0.03 * A;
    let e: Eyes = !still && s % 3.8 < 0.12 ? 'closed' : 'open';
    switch (mood) {
      case 'wave': g.rz = 2.6; g.re = -0.4 + Math.sin(t * 10) * 0.45 * A; g.tilt = -0.06; g.hy = 0.1; e = 'happy'; break;
      case 'listening': g.hx = 0.12; g.hy = -0.18; g.tilt = 0.06; g.look = 0.01; break;
      case 'thinking': g.rx = -1.25; g.rz = 0.25; g.re = -2.1; g.tilt = 0.1; g.hx = -0.12; g.look = 0.035; break;
      case 'happy': {
        g.lz = 2.75 + Math.sin(t * 9) * 0.2 * A; g.rz = 2.75 - Math.sin(t * 9) * 0.2 * A; g.le = g.re = -0.2;
        g.y = still ? 0.06 : Math.abs(Math.sin(t * 6)) * 0.4 * Math.max(0, 1 - t / 2.4);
        g.lk = g.rk = Math.abs(Math.sin(t * 6)) * 0.3 * A; e = 'happy'; break;
      }
      case 'puzzled': g.lz = g.rz = 0.9; g.le = g.re = -1.4; g.lx = g.rx = -0.4; g.y = 0.04; g.tilt = Math.sin(t * 2) * 0.12 * A + (still ? 0.1 : 0); g.hx = 0.1; break;
      case 'sleeping': e = 'closed'; g.tilt = 0.12; g.hx = 0.35; g.lz = g.rz = 0.06; g.le = g.re = -0.1; g.y = Math.sin(s * 1.1) * 0.03 * A - 0.03; break;
      case 'point': g.turn = -0.6; g.rz = 1.5; g.re = -0.05; g.rx = -0.25; g.hy = 0.25; break;
      case 'dance': {
        const b = t * Math.PI * 3.2;
        g.y = -Math.abs(Math.sin(b)) * 0.12 * A; g.lk = g.rk = Math.abs(Math.sin(b)) * 0.5 * A; g.lhx = -g.lk * 0.5; g.rhx = -g.rk * 0.5;
        g.tw = Math.sin(b / 2) * 0.35 * A; g.hx = Math.sin(b) * 0.12 * A; g.hy = -g.tw * 0.6; g.lz = g.rz = 0.55; g.le = g.re = -1.5;
        g.lx = -0.3 + Math.sin(b) * 0.6 * A; g.rx = -0.3 - Math.sin(b) * 0.6 * A; g.tilt = Math.sin(b / 2) * 0.08 * A; e = 'happy'; break;
      }
      case 'clap': { const o = ((Math.sin(t * 12) + 1) / 2) * A; g.lx = g.rx = -1.35; g.lz = g.rz = -0.15 + o * 0.45; g.le = g.re = -0.35; e = 'happy'; break; }
      case 'walk': {
        const w = Math.sin(t * 6) * A;
        g.lhx = w * 0.55; g.rhx = -w * 0.55; g.lk = Math.max(0, -w) * 0.8; g.rk = Math.max(0, w) * 0.8;
        g.lx = -w * 0.5; g.rx = w * 0.5; g.le = g.re = -0.5; g.y = Math.abs(Math.cos(t * 6)) * 0.06 * A; break;
      }
      default: break;
    }
    return { pose: g, eyes: e };
  }

  function update(mood: BolaMood, t: number, s: number, still: boolean) {
    const { pose, eyes: e } = target(mood, t, s, still);
    // Ease towards the pose, so moods blend instead of snapping. Still: arrive at once.
    const k = still ? 1 : 0.16;
    for (const key of POSE_KEYS) cur[key] += (pose[key] - cur[key]) * k;
    showEyes(e);
    group.rotation.y = cur.turn;
    body.position.y = cur.y;
    torso.rotation.set(0, cur.tw, cur.tilt);
    head.rotation.set(cur.hx, cur.hy, 0);
    eyes.open.forEach((m) => { m.position.y = 0.06 + cur.look; });
    arms.l.sh.rotation.set(cur.lx, 0, -cur.lz);
    arms.r.sh.rotation.set(cur.rx, 0, cur.rz);
    arms.l.el.rotation.x = cur.le;
    arms.r.el.rotation.x = cur.re;
    legs.l.sh.rotation.x = cur.lhx;
    legs.r.sh.rotation.x = cur.rhx;
    legs.l.el.rotation.x = cur.lk;
    legs.r.el.rotation.x = cur.rk;
    const A = still ? 0 : 1;
    leaves.forEach(({ g, side }) => { g.rotation.z = side * Math.sin(s * 3 + side) * 0.12 * A + (mood === 'happy' ? Math.sin(t * 14) * 0.25 * A : 0); });
    sprout.rotation.y = mood === 'happy' ? t * 6 * A : Math.sin(s * 1.3) * 0.2 * A;
  }

  return {
    group,
    update,
    dispose: () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); },
  };
}
