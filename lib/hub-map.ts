/**
 * Location names by id, shared by every list that needs them. Without this each list waited for its
 * own `GET hub` before it could ask for its rows. Held for a minute, and dropped as soon as a
 * location is written or someone signs in or out (see lib/api.ts), so it never outlives either.
 */
type HubNames = Record<string, string>;

const HOLD_MS = 60_000;
let held: { names: Promise<HubNames>; until: number } | null = null;

export function sharedHubMap(load: () => Promise<HubNames>, now = Date.now()): Promise<HubNames> {
  if (held && now < held.until) return held.names;
  const entry = { names: load(), until: now + HOLD_MS };
  held = entry;
  // A failed load is not an answer: the next list asks again.
  entry.names.catch(() => { if (held === entry) held = null; });
  return entry.names;
}

export function forgetHubMap(): void {
  held = null;
}

/** Whether a write to this endpoint can change which locations exist, or whose locations they are. */
export const changesHubMap = (endpoint: string) => /^\/?(hub|auth|users)(\/|\?|$)/.test(endpoint);
