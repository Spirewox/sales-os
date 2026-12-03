/**
 * Catalogue and events.
 *
 * Products, prices, stores and events are the real ones from fudfarmer.com
 * (checked 25 Oct 2026). Two prices are marked PLACEHOLDER — the site lists
 * those items without a price, so they must be confirmed before launch.
 *
 * In production this becomes GET /catalog?store=…, projected server-side.
 * It must never ship cost, supplier or consignment fields.
 */


export interface Store {
  id: string;
  name: string;
  area: string;
  city: 'Ile-Ife' | 'Lagos';
  landmark: string;
}

export const STORES: Store[] = [
  { id: 'asherifa', name: 'Asherifa', area: 'Ola Asherifa Estate', city: 'Ile-Ife', landmark: 'Shop B1 & B2, GABFEL Complex, opposite NDLEA office' },
  { id: 'crownland', name: 'Crownland', area: 'Ooni Crownland Estate', city: 'Ile-Ife', landmark: '3rd Avenue' },
  { id: 'alade', name: 'Alade Market', area: 'Allen Avenue, Ikeja', city: 'Lagos', landmark: 'Opposite Alade Market Mosque' },
  { id: 'oniwaya', name: 'Oniwaya', area: 'Agege', city: 'Lagos', landmark: 'Oniwaya end' },
];

export const STORE_OF: Record<string, Store> = STORES.reduce((a, s) => { a[s.id] = s; return a; }, {} as Record<string, Store>);

/**
 * The real shelves, as the business keeps them.
 *
 * Taken literally from the client's own list rather than tidied. Several
 * pairs look mergeable from outside the business (Fish and Seafood, Grain
 * and Grains & Staples, Palm Oil sitting beside Oil and Spice, the
 * individual animals beside Beef & Exotic). Those were put back to the
 * client, who confirmed all nineteen are separate shelves. Someone else's
 * product taxonomy is not ours to rationalise.
 *
 * 'Ready meals' is deliberately NOT one of the shelves: prepared food is its
 * own vertical on the launcher (see lib/kitchen.ts), not a shelf in the
 * fresh shop. It stays in this union because those products exist and have
 * to live somewhere.
 */
export type Category =
  | 'Fish'
  | 'Seafood'
  | 'Chicken'
  | 'Turkey'
  | 'Goat'
  | 'Cow'
  | 'Ram'
  | 'Sheep'
  | 'Beef & Exotic'
  | 'Sausage'
  | 'Palm Oil'
  | 'Oil and Spice'
  | 'Grain'
  | 'Flour'
  | 'Tuber'
  | 'Grains & Staples'
  | 'Honey'
  | 'Kitchen'
  | 'Snacks'
  | 'Ready meals';

/** The shop's category row: nineteen shelves in the order the business
 *  lists them, each with its own 3D icon. The tints stay because they group
 *  the row into families at a glance (water cool, poultry and oils warm,
 *  livestock khaki, staples neutral) which is what stops a nineteen-item
 *  row reading as an undifferentiated strip. */
export const CATEGORIES: { key: Category; label: string; icon: string; tint: string }[] = [
  { key: 'Fish', label: 'Fish', icon: 'cat-fish', tint: '#DCEBF5' },
  { key: 'Seafood', label: 'Seafood', icon: 'cat-seafood', tint: '#DCEBF5' },
  { key: 'Chicken', label: 'Chicken', icon: 'cat-poultry', tint: '#FBEACB' },
  { key: 'Turkey', label: 'Turkey', icon: 'cat-turkey', tint: '#FBEACB' },
  // Khaki, not sand: a tile close in value to the cream ground stops reading
  // as a tile at all.
  { key: 'Goat', label: 'Goat', icon: 'cat-goat', tint: '#E4DCC2' },
  { key: 'Cow', label: 'Cow', icon: 'cat-cow', tint: '#E4DCC2' },
  { key: 'Ram', label: 'Ram', icon: 'cat-ram', tint: '#E4DCC2' },
  { key: 'Sheep', label: 'Sheep', icon: 'cat-sheep', tint: '#E4DCC2' },
  // Labels are shortened where the full shelf name clips at tile width.
  { key: 'Beef & Exotic', label: 'Beef', icon: 'cat-beef-exotic', tint: '#F7DDD6' },
  { key: 'Sausage', label: 'Sausage', icon: 'cat-sausage', tint: '#F7DDD6' },
  { key: 'Palm Oil', label: 'Palm oil', icon: 'cat-palm-oil', tint: '#FBEACB' },
  { key: 'Oil and Spice', label: 'Oil & spice', icon: 'cat-oil-spice', tint: '#FBEACB' },
  { key: 'Grain', label: 'Grain', icon: 'cat-grain', tint: '#EFE8DA' },
  { key: 'Flour', label: 'Flour', icon: 'cat-flour', tint: '#EFE8DA' },
  { key: 'Tuber', label: 'Tuber', icon: 'cat-tuber', tint: '#EFE8DA' },
  { key: 'Grains & Staples', label: 'Staples', icon: 'cat-staples', tint: '#EFE8DA' },
  { key: 'Honey', label: 'Honey', icon: 'cat-honey', tint: '#FBEACB' },
  { key: 'Kitchen', label: 'Kitchen', icon: 'cat-kitchen', tint: '#D9EADD' },
  { key: 'Snacks', label: 'Snacks', icon: 'cat-snacks', tint: '#E9E1F2' },
];

export interface Product {
  id: string;
  sku: string;
  name: string;
  /** The one-line description a shopper needs, not a spec sheet. */
  blurb?: string;
  category: Category;
  /** Naira, per `unit`. */
  price: number;
  unit: string;
  /** Set when fudfarmer.com did not publish a price — confirm before launch. */
  pricePlaceholder?: boolean;
  /** Undefined = every store. Otherwise only these stores can supply it. */
  stores?: string[];
  /** Coarse availability — never the exact count, which is commercially
   *  sensitive and changes hourly. */
  stock: 'in' | 'low' | 'out';
  /** Real photograph, square, from fudfarmer.com. Absent for items we have no
   *  shot of yet — the UI falls back rather than showing a broken frame. */
  image?: string;
  topSeller?: boolean;
  /**
   * PLACEHOLDER — nothing in the catalogue tells us what is actually new, so
   * this is set by hand to seed the home promo rail. It must come from the
   * CRM (a listed-on date) before launch: "NEW IN" on something the shop has
   * carried for a year is the kind of small lie that teaches people to stop
   * reading the banner.
   */
  isNew?: boolean;
}

export const PRODUCTS: Product[] = [
  {
    id: 'p-hake', sku: 'FSH-HKE', name: 'Hake', blurb: 'Frozen cut · mild, firm white fish',
    category: 'Fish', price: 4_900, unit: 'kg', image: '/products/hake.jpg', stock: 'in', topSeller: true,
  },
  {
    id: 'p-titus', sku: 'FSH-TTS', name: 'Titus Fish', blurb: 'Frozen cut · rich and oily',
    category: 'Fish', price: 9_500, unit: 'kg', image: '/products/titus.jpg', stock: 'in', topSeller: true,
    isNew: true,
  },
  {
    id: 'p-mullet', sku: 'FSH-MLT', name: 'Mullet Fish', blurb: 'Frozen cut · everyday value',
    category: 'Fish', price: 3_900, unit: 'kg', image: '/products/mullet.jpg', stock: 'low', topSeller: true,
  },
  {
    id: 'p-turkey', sku: 'TKY-WNG', name: 'Turkey Wings', blurb: 'Frozen · meaty, great for stew',
    category: 'Turkey', price: 10_000, unit: 'kg', image: '/products/turkey.jpg', stock: 'in', topSeller: true,
  },
  {
    id: 'p-chicken', sku: 'CHK-WHL', name: 'Whole Chicken', blurb: 'Frozen · whole bird',
    // PLACEHOLDER: fudfarmer.com names this product but publishes no price.
    category: 'Chicken', price: 7_200, unit: 'kg', pricePlaceholder: true, stock: 'in',
  },
  {
    id: 'p-beef', sku: 'BEF-PRM', name: 'Premium Beef Cuts', blurb: 'No bones, no cartilage, no ponmo',
    category: 'Beef & Exotic', price: 11_000, unit: 'kg', image: '/products/beef.jpg', stock: 'in', topSeller: true,
  },
  {
    id: 'p-goat', sku: 'GOT-PRM', name: 'Premium Goat Meat', blurb: 'Farm-raised · cut to order',
    category: 'Goat', price: 13_500, unit: 'kg', image: '/products/goat.jpg', stock: 'in', topSeller: true,
  },
  {
    id: 'p-eba', sku: 'MEAL-EBA', name: 'Eba & Efo in Egusi', blurb: 'With beef, dried panla and ponmo',
    category: 'Ready meals', price: 6_000, unit: 'portion', stores: ['alade'], image: '/products/eba.jpg', stock: 'in',
  },
  {
    id: 'p-amala', sku: 'MEAL-AML', name: 'Amala & Beef Soup', blurb: 'Served with ewedu',
    category: 'Ready meals', price: 6_000, unit: 'portion', stores: ['alade'], image: '/products/amala.jpg', stock: 'in',
  },
  {
    id: 'p-palmoil', sku: 'OIL-PLM', name: 'Palm Oil', blurb: 'Pure, unadulterated',
    // PLACEHOLDER: named on the site without a price.
    category: 'Palm Oil', price: 46_000, unit: '25L', pricePlaceholder: true, stock: 'in',
  },
];

/** Still to come, soonest first. A night that has happened is not a listing,
 *  and showing it with a Reserve button is how someone turns up to a locked
 *  door. */
export function upcomingEvents(now = Date.now()): FudEvent[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return EVENTS.filter((e) => new Date(e.date).getTime() >= today.getTime()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

/** What this store can supply.
 *
 *  There is NO tier gating: every customer can buy the entire in-store range.
 *  Tier changes what you are given and what you pay from the wallet, never
 *  what you are allowed to buy. The only constraint is location — a ready
 *  meal made at Alade cannot be collected in Ile-Ife. */
export interface ShelfItem extends Product {
  unavailableHere: boolean;
}

export function shelfFor(storeId: string): ShelfItem[] {
  return PRODUCTS.map((p) => ({
    ...p,
    unavailableHere: p.stores ? !p.stores.includes(storeId) : false,
  }));
}

/* ─────────── Events ───────────
 *
 * THESE ARE NOT ANIMAL SHARES. They are real evenings the business runs in
 * Ikeja — Jollof Friday, Suya & Small Chops Night — ticketed, with a venue,
 * a start time and real capacity. Worth saying plainly because the Events
 * tile used to open What's on, which is shares and sales, so the one thing
 * in the app actually called "Events" showed you meat.
 *
 * Entry is paid through the Alade Market WhatsApp, not at the venue.
 */

/**
 * PLACEHOLDER DATES. The two events below are real, taken from the business
 * (the venue, the price and the capacity are theirs); the dates were
 * '2026-10-30' and '2026-11-06' and had both passed, which rendered the
 * screen as an empty list and read as broken rather than unseeded. They are
 * relative now so the prototype always has something on.
 *
 * REAL DATES HAVE TO COME FROM THE BUSINESS before this ships. An evening
 * advertised on a night nobody is cooking is worse than no listing.
 */
const inDays = (n: number): string => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export interface FudEvent {
  id: string;
  name: string;
  tagline: string;
  /** ISO date. */
  date: string;
  startTime: string;
  endTime?: string;
  venue: string;
  city: string;
  price: number;
  seats: number;
  seatsLeft: number;
  emoji: string;
  /** True when the site did not state a year for the date. */
  dateUnconfirmed?: boolean;
}

export const EVENTS: FudEvent[] = [
  {
    id: 'ev-jollof', name: 'Jollof Friday',
    tagline: 'Jollof rice & jollof pasta, sides, mocktails and cocktails',
    date: inDays(5), startTime: '6:00 PM', endTime: '9:00 PM',
    venue: '19a Akin Osiyemi Street, off Allen Avenue',
    city: 'Lagos', price: 15_000, seats: 50, seatsLeft: 50, emoji: '\u{1F35A}',
  },
  {
    id: 'ev-suya', name: 'Suya & Small Chops Night',
    tagline: 'Suya, small chops and drinks',
    // The site showed "6 Nov" with no year, so the real cadence is unknown.
    date: inDays(12), startTime: '6:00 PM', endTime: '9:00 PM',
    venue: '19a Akin Osiyemi Street, off Allen Avenue',
    city: 'Lagos', price: 15_000, seats: 50, seatsLeft: 32, emoji: '\u{1F356}',
    dateUnconfirmed: true,
  },
];

/** The one number FudFarmer takes orders and bookings on. */
export const WHATSAPP = '2348064474094';

export function whatsappLink(message: string): string {
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;
}
