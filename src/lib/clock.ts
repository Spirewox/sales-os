/**
 * A clock the render can read.
 *
 * An order in flight is the one thing in this app that changes without
 * anybody touching the phone: it is packed, it leaves, it arrives. The screen
 * has to move on its own or the whole idea of tracking is a lie.
 *
 * The obvious way to do that — call `Date.now()` while rendering — is exactly
 * what the React Compiler refuses, and it is right to: a component that reads
 * the wall clock during render produces a different tree every time it is
 * called, which is the definition of impure. It also would not update on its
 * own; it would only look right by accident, whenever something else
 * happened to re-render it.
 *
 * So the clock is a store like every other piece of state here. It holds one
 * number, an interval moves that number, and subscribers re-render when it
 * does. `getSnapshot` returns the held value — never a fresh reading — so two
 * renders in the same tick agree, which is what React requires.
 *
 * ONE MINUTE, not one second. Nothing on screen is finer than "about twenty
 * minutes away", and a timer that wakes the tree sixty times more often than
 * the copy can change is a battery cost with no reader.
 *
 * The interval only exists while something is watching. A phone sitting on a
 * shelf with the app backgrounded has no subscribers and no timer.
 */

const TICK_MS = 60_000;

let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

export function subscribeClock(cb: () => void): () => void {
  listeners.add(cb);
  // The held value may be minutes old if nothing has watched the clock for a
  // while. Refresh on the way in: React re-reads the snapshot straight after
  // subscribing, so a stale first paint corrects itself on the same frame.
  now = Date.now();
  if (!timer) {
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function clockSnapshot(): number {
  return now;
}

/** Server rendering has no clock worth having and no interval to run. Zero is
 *  read by `stageOf` as "before everything", so an order server-renders at its
 *  first stage rather than at a time that will not match the client. */
export function serverClockSnapshot(): number {
  return 0;
}
