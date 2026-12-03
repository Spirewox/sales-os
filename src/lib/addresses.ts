/**
 * Where to bring it.
 *
 * Delivery used to be two text fields on the checkout sheet, written into a
 * single blob of preferences and re-read next time. That is enough to get one
 * bag to one place, and it is not an ecommerce system:
 *
 *  - A person has more than one address. Home on Saturday, the office on
 *    Tuesday, their mother's place at Christmas. One slot means retyping a
 *    street name every time the destination changes, on a phone keyboard,
 *    at the moment they are trying to pay.
 *  - An order needs to remember where it went. A preference is current state;
 *    a receipt is history. Overwriting the preference silently rewrites where
 *    last month's order was delivered, which is the sort of thing people only
 *    notice when they are trying to work out what went wrong.
 *  - Somebody has to find the place. In Lagos a street name is frequently not
 *    enough, so there is a line for the landmark and the gateman, which is
 *    what an address actually is here.
 *
 * ──────────────────────────────────────────────────────────────────────
 * WHAT THIS FILE STILL DOES NOT KNOW: whether any of it is real. There is no
 * geocoding, no map, no zone check and no validation beyond "not empty". A
 * human reads these lines and calls the number. Nothing here may ever imply
 * the app has confirmed an address is reachable.
 * ──────────────────────────────────────────────────────────────────────
 *
 * In production this is GET/POST/DELETE /me/addresses and the ids come from
 * the server. The local store is the prototype's stand-in and keeps the same
 * shape, so the screens do not change when it is swapped.
 */

import { storage } from './storage';

export interface Address {
  id: string;
  /** What the customer calls it: Home, Office, Mum's. Theirs, not a fixed
   *  enum — somebody's "Shop" is somebody else's "Site". */
  label: string;
  /** Street and area, as they would say it out loud. */
  line: string;
  /** The bit that actually gets a rider to the gate. Optional, and asked for
   *  rather than demanded: plenty of addresses do not need one. */
  landmark?: string;
  /** Who the rider calls on arrival. Per address, not per account: a delivery
   *  to the office goes to whoever is at the office. */
  phone: string;
}

const KEY = 'fudfarmer_customer_addresses';
/** Which one checkout starts on. Held apart from the list so re-saving an
 *  address cannot quietly change which is default. */
const DEFAULT_KEY = 'fudfarmer_customer_address_default';

const listeners = new Set<() => void>();
function emit(): void { listeners.forEach((l) => l()); }

export function subscribeAddresses(cb: () => void): () => void {
  listeners.add(cb);
  const offList = storage.subscribeExternal(KEY, cb);
  const offDefault = storage.subscribeExternal(DEFAULT_KEY, cb);
  return () => { listeners.delete(cb); offList(); offDefault(); };
}

const EMPTY: Address[] = [];
let cachedRaw: string | null = null;
let cached: Address[] = EMPTY;

export function addressesSnapshot(): Address[] {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return EMPTY;
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = JSON.parse(raw) as Address[];
    }
    return cached;
  } catch { return EMPTY; }
}

export function serverAddressesSnapshot(): Address[] { return EMPTY; }

function write(list: Address[]): void {
  try { storage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode */ }
  emit();
}

/** Timestamp plus a random tail, matching how the rest of the prototype makes
 *  ids. Replaced by the server's id the moment there is a server. */
function newId(): string {
  return `addr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function saveAddress(draft: Omit<Address, 'id'> & { id?: string }): Address {
  const list = addressesSnapshot();
  const address: Address = {
    id: draft.id ?? newId(),
    label: draft.label.trim(),
    line: draft.line.trim(),
    landmark: draft.landmark?.trim() || undefined,
    phone: draft.phone.trim(),
  };
  const i = list.findIndex((a) => a.id === address.id);
  write(i >= 0 ? list.map((a) => (a.id === address.id ? address : a)) : [...list, address]);
  // First address saved becomes the default without being asked. There is
  // nothing to choose between.
  if (!storage.getItem(DEFAULT_KEY)) setDefaultAddress(address.id);
  return address;
}

export function removeAddress(id: string): void {
  const left = addressesSnapshot().filter((a) => a.id !== id);
  write(left);
  // A default pointing at a deleted address would silently become "no
  // address" at checkout, which looks like the app forgot. Move it.
  if (defaultAddressId() === id) {
    if (left.length) setDefaultAddress(left[0].id);
    else {
      try { storage.removeItem(DEFAULT_KEY); } catch { /* private mode */ }
      emit();
    }
  }
}

export function defaultAddressId(): string | null {
  try { return storage.getItem(DEFAULT_KEY); } catch { return null; }
}

export function setDefaultAddress(id: string): void {
  try { storage.setItem(DEFAULT_KEY, id); } catch { /* private mode */ }
  emit();
}

export function addressById(id: string | undefined, list: Address[]): Address | undefined {
  return id ? list.find((a) => a.id === id) : undefined;
}

/** The one checkout opens on: the chosen default, else the only one there is,
 *  else nothing and checkout asks. */
export function preferredAddress(list: Address[]): Address | undefined {
  return addressById(defaultAddressId() ?? undefined, list) ?? list[0];
}

/** Everything a human needs on one line, for a receipt or a WhatsApp message.
 *  The landmark is joined with an em dash rather than a comma so it reads as
 *  an aside to the address rather than another part of it. */
export function oneLine(a: Address): string {
  return a.landmark ? `${a.line} — ${a.landmark}` : a.line;
}

/** Enough to deliver to. Deliberately thin: the only thing a frontend can
 *  honestly check is that somebody typed something. */
export function usable(a: Address): boolean {
  return a.line.trim().length > 2 && a.phone.trim().length > 5;
}
