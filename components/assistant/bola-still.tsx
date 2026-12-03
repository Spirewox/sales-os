import { BOLA_COLORS } from './bola-model';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const c = Object.fromEntries(Object.entries(BOLA_COLORS).map(([k, v]) => [k, hex(v)])) as Record<keyof typeof BOLA_COLORS, string>;

/**
 * Bola drawn flat, front on: the same colours and shapes as the 3D model. Shown while three.js
 * loads, and instead of the model where there is no WebGL.
 */
export function BolaStill({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 100 120" className={className} role="img" aria-label="Bola">
      <path d="M50 6 C52 10 49 14 50 18" stroke={c.greenD} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <ellipse cx="42" cy="9" rx="8" ry="3.5" fill={c.leaf} transform="rotate(-20 42 9)" />
      <ellipse cx="58" cy="9" rx="8" ry="3.5" fill={c.leaf} transform="rotate(20 58 9)" />
      <path d="M33 22 Q50 12 67 22 L68 28 L32 28 Z" fill={c.fila} />
      <rect x="31" y="26" width="38" height="3" rx="1.5" fill={c.gold} />
      <circle cx="50" cy="44" r="20" fill={c.green} />
      <rect x="35" y="35" width="30" height="18" rx="9" fill={c.glass} />
      <rect x="41" y="40" width="4" height="7" rx="2" fill={c.glow} />
      <rect x="55" y="40" width="4" height="7" rx="2" fill={c.glow} />
      <path d="M46 49 Q50 52 54 49" stroke={c.glow} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M36 68 Q50 62 64 68 L72 100 Q50 106 28 100 Z" fill={c.dash} />
      <path d="M42 66 L50 80 L58 66" stroke={c.gold} strokeWidth="2" fill="none" />
      <circle cx="50" cy="66" r="9" fill="none" stroke={c.coral} strokeWidth="3" strokeDasharray="2 1.5" />
      <rect x="28" y="98" width="44" height="3" rx="1.5" fill={c.gold} />
      <rect x="39" y="101" width="8" height="13" rx="4" fill={c.pants} />
      <rect x="53" y="101" width="8" height="13" rx="4" fill={c.pants} />
      <ellipse cx="43" cy="115" rx="6" ry="2.5" fill={c.sandal} />
      <ellipse cx="57" cy="115" rx="6" ry="2.5" fill={c.sandal} />
    </svg>
  );
}
