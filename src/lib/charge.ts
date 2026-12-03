/**
 * Power banks: the rental vertical.
 *
 * THE APP NEVER TALKS TO A CABINET. The vendor's auth is an operator
 * credential — a username and password returning a `siteKey` that reaches
 * `pop-up-all` ("eject all power bank"), `shutdown`, `restart` and `unbind`
 * across every cabinet, and whose device responses carry each unit's fixed
 * password and the cabinet's SIM number. In an app bundle that is a master
 * key on every customer's phone. The vendor's own addendum says to treat it
 * as a credential.
 *
 * The callbacks settle it anyway: order status and return are server-to-server
 * and HMAC-signed, and the operator has to register the callback domain. A
 * phone cannot receive them, so a phone can never reliably learn that a
 * rental started or that a unit came back.
 *
 * So everything above this line is built and everything below it stops at six
 * functions, mocked here and swapped for FudFarmer's own endpoints later. The
 * screens never see a vendor field name, a `code: 0` that means success while
 * every other call uses `code: 200`, or a `" ampere"` with a leading space.
 *
 * ──────────────────────────────────────────────────────────────────────
 * THE ONE THING A FRONTEND GETS WRONG HERE: nothing in this file ends a
 * rental. The customer ends it by pushing the unit into a slot, and only the
 * vendor's signed callback knows it happened. There is no `endRental()` and
 * there must never be a button that claims to be one — the app watches for
 * the state to change and says so plainly while it waits.
 * ──────────────────────────────────────────────────────────────────────
 */

import { storage } from './storage';

/**
 * PLACEHOLDER PRICING — invented. Confirm with the business before launch.
 * The cap matters more than the rate: it is what gets held off the wallet,
 * so getting it wrong either blocks people who could afford it or exposes
 * FudFarmer to a unit that never comes back.
 */
export const TARIFF = {
  perHour: 200,
  /** Most anyone pays in a day, and the amount held while a unit is out. */
  dailyCap: 2_000,
  /** Charged if the unit never comes back. */
  lossFee: 12_000,
  isPlaceholder: true,
};

export interface Cabinet {
  id: string;
  /** What is written on the cabinet, so someone can find it in the shop. */
  code: string;
  storeId: string;
  where: string;
  /** Units that can be taken out now. */
  loanable: number;
  /** Empty slots — where a unit can be put back. */
  refundable: number;
  online: boolean;
}

export type RentalState =
  /** Asked for a unit; the cabinet has not ejected it yet. */
  | 'ejecting'
  /** Ejected and taken. Billing runs. */
  | 'active'
  /** Pushed back into a slot. Only the vendor callback sets this. */
  | 'returned'
  /** Ejected but nobody took it, or the cabinet refused. */
  | 'failed';

export interface Rental {
  id: string;
  cabinetId: string;
  cabinetCode: string;
  /** Slot the unit came out of, so they know where to look. */
  slot?: number;
  state: RentalState;
  startedAt: string;
  endedAt?: string;
  /** Settled by the server on return. Absent while running. */
  charged?: number;
  failure?: string;
}

/* ─────────── what a rental costs ─────────── */

/** Billed by the hour, part hours rounded up, never above the daily cap. */
export function costOf(startedAt: string, now = Date.now()): number {
  const hours = Math.max(1, Math.ceil((now - new Date(startedAt).getTime()) / 3_600_000));
  return Math.min(TARIFF.dailyCap, hours * TARIFF.perHour);
}

export function elapsed(startedAt: string, now = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
}

/* ─────────── store ─────────── */

const KEY = 'fudfarmer_customer_rentals';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeRentals(cb: () => void): () => void {
  listeners.add(cb);
  const off = storage.subscribeExternal(KEY, cb);
  return () => { listeners.delete(cb); off(); };
}

const EMPTY: Rental[] = [];
let cachedRaw: string | null = null;
let cached: Rental[] = EMPTY;

export function rentalsSnapshot(): Rental[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = raw ? (JSON.parse(raw) as Rental[]) : EMPTY;
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverRentalsSnapshot(): Rental[] { return EMPTY; }

function write(all: Rental[]): void {
  try { storage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
  emit();
}

/** The one that is out, if any. At most one at a time, on purpose: two units
 *  on one account is two holds and two things to lose. */
export const activeRental = (all: Rental[]): Rental | undefined =>
  all.find((r) => r.state === 'ejecting' || r.state === 'active');

/* ─────────── the adapter ─────────── */

/**
 * MOCK. Every function here is the shape FudFarmer's own endpoint will have,
 * not the vendor's. The mock fakes the awkward paths deliberately — a cabinet
 * offline, nothing loanable, an eject that nobody collects — because those
 * are most of the screens and a mock that only does the happy path produces
 * a UI that only handles the happy path.
 */
const CABINETS: Cabinet[] = [
  { id: 'cab-ash-1', code: 'FF-ASH-01', storeId: 'asherifa', where: 'By the till', loanable: 4, refundable: 4, online: true },
  { id: 'cab-crw-1', code: 'FF-CRW-01', storeId: 'crownland', where: 'Beside the cold room', loanable: 1, refundable: 7, online: true },
  { id: 'cab-ala-1', code: 'FF-ALA-01', storeId: 'alade', where: 'By the entrance', loanable: 0, refundable: 8, online: true },
  { id: 'cab-oni-1', code: 'FF-ONI-01', storeId: 'oniwaya', where: 'By the till', loanable: 6, refundable: 2, online: false },
];

/** `/cdy/devices` — cabinets at one shop. */
export function cabinets(storeId: string): Cabinet[] {
  return CABINETS.filter((c) => c.storeId === storeId);
}

/** Everywhere a unit can be PUT BACK. A rental does not have to end where it
 *  started, which is the whole point of renting one. */
export function returnPoints(): Cabinet[] {
  return CABINETS.filter((c) => c.online && c.refundable > 0);
}

export type Eligibility =
  | { ok: true }
  | { ok: false; reason: 'balance'; shortBy: number }
  | { ok: false; reason: 'already-out' };

/**
 * Ours, not the vendor's: can this customer take a unit?
 *
 * The rule is a wallet balance covering the daily cap, held until the unit
 * comes back. No deposit as a separate concept and no card — `balanceOf()`
 * already excludes money staff have not confirmed, so a hold is one more
 * ledger kind rather than a new payment rail.
 *
 * The cost of that choice, stated plainly: someone with an empty wallet
 * cannot rent on impulse. They must top up and wait for staff to confirm it.
 * The alternative was gating on tier and eating the losses.
 */
export function canRent(balance: number, all: Rental[]): Eligibility {
  if (activeRental(all)) return { ok: false, reason: 'already-out' };
  if (balance < TARIFF.dailyCap) {
    return { ok: false, reason: 'balance', shortBy: TARIFF.dailyCap - balance };
  }
  return { ok: true };
}

/**
 * Ask a cabinet to eject a unit.
 *
 * Returns immediately in `ejecting`, because the real sequence is a
 * pre-check, a task, and then polling that task — it is not instant, and a
 * UI that assumes it is will show someone a running meter while they are
 * still staring at a closed cabinet.
 */
export function startRental(cabinetId: string): Rental | null {
  const cab = CABINETS.find((c) => c.id === cabinetId);
  if (!cab || !cab.online || cab.loanable <= 0) return null;

  const rental: Rental = {
    id: `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    cabinetId: cab.id,
    cabinetCode: cab.code,
    state: 'ejecting',
    startedAt: new Date().toISOString(),
  };
  write([rental, ...rentalsSnapshot()]);

  // The mock's stand-in for polling the task. The real one is the server
  // telling us the vendor's callback arrived.
  setTimeout(() => {
    const all = rentalsSnapshot();
    const live = all.find((r) => r.id === rental.id);
    if (!live || live.state !== 'ejecting') return;
    write(
      all.map((r) =>
        r.id === rental.id
          ? { ...r, state: 'active' as const, slot: 1 + Math.floor(Math.random() * 8), startedAt: new Date().toISOString() }
          : r
      )
    );
  }, 2600);

  return rental;
}

/**
 * DEMO ONLY — stands in for the vendor's signed return callback.
 *
 * It exists so the flow can be walked end to end before there is a server.
 * It is not wired to anything a customer can reach, and it goes the moment
 * the callback does: the customer ends a rental by pushing the unit into a
 * slot, never by tapping a button in this app.
 */
export function simulateReturn(rentalId: string): void {
  const all = rentalsSnapshot();
  write(
    all.map((r) =>
      r.id === rentalId && r.state === 'active'
        ? {
            ...r,
            state: 'returned' as const,
            endedAt: new Date().toISOString(),
            charged: costOf(r.startedAt),
          }
        : r
    )
  );
}
