/**
 * The CRM seam.
 *
 * In production every function here becomes an authenticated call to the
 * FudFarmer API, scoped server-side to the session's customer id. For the
 * prototype they read a local seed, so the app runs standalone.
 *
 * The rule that survives the swap: NOTHING here takes a customer id from the
 * caller. The session decides whose data comes back. A function that accepted
 * an id would let anyone read anyone.
 */

import { storage } from './storage';
import { CustomerProfile, CustomerOrder, OrderState, Registration, CreditSummary } from './types';
import { deriveTier } from './tiers';

/* ─────────── Phone normalisation ───────────
 * Nigerian numbers arrive in at least four shapes. Matching has to be exact
 * once normalised, because a loose match on a phone number means linking a
 * customer to the wrong account — and this number is the whole security model.
 *
 *   0803 123 4567   → 8031234567
 *   +234 803 ...    → 8031234567
 *   234803...       → 8031234567
 *   803 123 4567    → 8031234567
 */
export function normalisePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('234')) return digits.slice(3);
  if (digits.startsWith('0')) return digits.slice(1);
  return digits;
}

/** A Nigerian mobile number is 10 digits once the country/trunk prefix is off. */
export function isValidPhone(raw: string): boolean {
  return normalisePhone(raw).length === 10;
}

export function formatPhone(raw: string): string {
  const n = normalisePhone(raw);
  if (n.length !== 10) return raw;
  return `0${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

/* ─────────── Seed (prototype only) ─────────── */

interface SeedCustomer {
  id: string;
  name: string;
  phone: string;
  type: string;
  companyName?: string;
  location?: string;
  joinedDate: string;
  totalOrders: number;
  totalSpent: number;
}

/** Mirrors the shape of CRM customers. Replaced by the API in production. */
const SEED: SeedCustomer[] = [
  {
    id: 'cust-001', name: 'Adaeze Okonkwo', phone: '08031234567', type: 'B2B',
    companyName: 'Mama Ada Kitchen', location: 'Alade Market, Ikeja',
    joinedDate: '2024-03-14', totalOrders: 24, totalSpent: 1_480_000,
  },
  {
    id: 'cust-002', name: 'Tunde Bakare', phone: '08129876543', type: 'B2B',
    companyName: 'Bakare Foods & Catering', location: 'Oniwaya, Agege',
    joinedDate: '2024-09-02', totalOrders: 11, totalSpent: 620_000,
  },
  {
    id: 'cust-003', name: 'Ngozi Eze', phone: '07065551234', type: 'B2C',
    location: 'Asherifa, Ile-Ife',
    joinedDate: '2025-06-21', totalOrders: 7, totalSpent: 148_000,
  },
  {
    id: 'cust-004', name: 'Ibrahim Yusuf', phone: '09011122233', type: 'B2C',
    location: 'Crownland, Ile-Ife',
    joinedDate: '2026-01-08', totalOrders: 2, totalSpent: 36_500,
  },
];

/** Look a customer up by the number they claimed with.
 *  Returns null when nothing matches — the caller must NOT reveal that to the
 *  customer, or the claim screen becomes a way to enumerate who buys here. */
export function findByPhone(phone: string): CustomerProfile | null {
  const n = normalisePhone(phone);
  // Registered-in-app customers are looked up too, so someone who signs up,
  // signs out and comes back is recognised instead of registering twice.
  const hit = SEED.find((c) => normalisePhone(c.phone) === n)
    ?? readRegistry().find((c) => normalisePhone(c.phone) === n);
  return hit ? toProfile(hit) : null;
}

function toProfile(c: SeedCustomer): CustomerProfile {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    type: c.type,
    companyName: c.companyName,
    location: c.location,
    joinedDate: c.joinedDate,
    totalOrders: c.totalOrders,
    totalSpent: c.totalSpent,
    tier: deriveTier(c.totalSpent, c.totalOrders),
  };
}

/* ─────────── Newly registered customers ───────────
 * Signed up in the app rather than found in the CRM. In production
 * `registerCustomer` is POST /register and the server owns the record; here
 * it writes locally so the prototype is self-contained.
 */

const REGISTRY_KEY = 'fudfarmer_customer_registry';

interface RegisteredCustomer extends SeedCustomer { storeId: string }

function readRegistry(): RegisteredCustomer[] {
  try {
    const raw = storage.getItem(REGISTRY_KEY);
    return raw ? (JSON.parse(raw) as RegisteredCustomer[]) : [];
  } catch { return []; }
}

export function registerCustomer(r: Registration): CustomerProfile {
  const record: RegisteredCustomer = {
    id: `cust-new-${Date.now()}`,
    name: r.name,
    phone: r.phone,
    type: r.type,
    companyName: r.companyName,
    location: STORE_LABEL[r.storeId] ?? '',
    storeId: r.storeId,
    joinedDate: new Date().toISOString().slice(0, 10),
    // A new customer starts at zero on both counts — which puts them on
    // Bronze. We never seed a flattering fake history.
    totalOrders: 0,
    totalSpent: 0,
  };
  try {
    storage.setItem(REGISTRY_KEY, JSON.stringify([...readRegistry(), record]));
  } catch { /* private mode */ }
  return toProfile(record);
}

/** Store id → the human label we show on a profile. Kept here rather than
 *  importing lib/catalog so this module stays free of catalogue concerns. */
const STORE_LABEL: Record<string, string> = {
  asherifa: 'Asherifa, Ile-Ife',
  crownland: 'Crownland, Ile-Ife',
  alade: 'Alade Market, Ikeja',
  oniwaya: 'Oniwaya, Agege',
};

/** The signed-in customer's own profile. Identity comes from the session. */
export function profileFor(customerId: string): CustomerProfile | null {
  const hit = SEED.find((c) => c.id === customerId)
    ?? readRegistry().find((c) => c.id === customerId);
  return hit ? toProfile(hit) : null;
}

/* ─────────── Orders ───────────
 * In production this is GET /me/orders — the server reads the customer from
 * the session token and projects each Sale down to the fields below. It must
 * never ship `profitMargin`, `profitAmount`, `agentName`, `notes`, or any
 * line's `unitCost` / `profit`.
 */

interface SeedOrder {
  id: string;
  customerId: string;
  date: string;
  /** Mirrors the CRM's own Sale.status vocabulary. */
  crmStatus: 'Pending' | 'Approved' | 'Paid' | 'Voided';
  isCredit?: boolean;
  amountPaid?: number;
  channel?: string;
  deliveryStatus?: string;
  lines: { name: string; sku: string; quantity: number; uom: string; unitPrice: number }[];
}

/* Products and prices are the real catalogue from fudfarmer.com (Oct 2026).
 * Meat and fish are sold per KG, not per carton. The two ready meals are
 * Alade Market only — a location constraint the catalogue will have to carry
 * in Phase 3, since showing them to an Ile-Ife customer would be a false
 * promise. */
const SEED_ORDERS: SeedOrder[] = [
  {
    id: 'sale-2041', customerId: 'cust-001', date: '2026-10-18', crmStatus: 'Paid',
    channel: 'Delivery', deliveryStatus: 'Delivered',
    lines: [
      { name: 'Premium Beef Cuts', sku: 'BEF-PRM', quantity: 25, uom: 'kg', unitPrice: 11_000 },
      { name: 'Turkey Wings (Frozen)', sku: 'TKY-WNG', quantity: 14, uom: 'kg', unitPrice: 10_000 },
    ],
  },
  {
    id: 'sale-2017', customerId: 'cust-001', date: '2026-09-29', crmStatus: 'Paid',
    channel: 'Delivery', deliveryStatus: 'Delivered',
    lines: [
      { name: 'Premium Farm-Raised Goat Meat', sku: 'GOT-PRM', quantity: 12, uom: 'kg', unitPrice: 13_500 },
      { name: 'Titus Fish (Frozen Cut)', sku: 'FSH-TTS', quantity: 10, uom: 'kg', unitPrice: 9_500 },
    ],
  },
  {
    id: 'sale-2066', customerId: 'cust-001', date: '2026-10-22', crmStatus: 'Approved',
    isCredit: true, amountPaid: 100_000, channel: 'Delivery', deliveryStatus: 'In Transit',
    lines: [
      { name: 'Premium Beef Cuts', sku: 'BEF-PRM', quantity: 18, uom: 'kg', unitPrice: 11_000 },
      { name: 'Hake (Frozen Cut)', sku: 'FSH-HKE', quantity: 20, uom: 'kg', unitPrice: 4_900 },
    ],
  },
  {
    id: 'sale-1988', customerId: 'cust-002', date: '2026-10-11', crmStatus: 'Paid',
    channel: 'Walk-In',
    lines: [
      { name: 'Turkey Wings (Frozen)', sku: 'TKY-WNG', quantity: 8, uom: 'kg', unitPrice: 10_000 },
      { name: 'Mullet Fish (Frozen Cut)', sku: 'FSH-MLT', quantity: 15, uom: 'kg', unitPrice: 3_900 },
    ],
  },
  {
    id: 'sale-2003', customerId: 'cust-002', date: '2026-09-14', crmStatus: 'Voided',
    channel: 'Pre-Order',
    lines: [
      { name: 'Premium Farm-Raised Goat Meat', sku: 'GOT-PRM', quantity: 6, uom: 'kg', unitPrice: 13_500 },
    ],
  },
  {
    id: 'sale-2055', customerId: 'cust-003', date: '2026-10-20', crmStatus: 'Pending',
    channel: 'Delivery', deliveryStatus: 'Pending Dispatch',
    lines: [
      { name: 'Hake (Frozen Cut)', sku: 'FSH-HKE', quantity: 5, uom: 'kg', unitPrice: 4_900 },
      { name: 'Whole Chicken (Frozen)', sku: 'CHK-WHL', quantity: 3, uom: 'kg', unitPrice: 7_200 },
    ],
  },
  {
    id: 'sale-1950', customerId: 'cust-003', date: '2026-08-30', crmStatus: 'Paid',
    channel: 'Walk-In',
    lines: [
      { name: 'Eba and Efo in Egusi', sku: 'MEAL-EBA', quantity: 2, uom: 'portions', unitPrice: 6_000 },
      { name: 'Titus Fish (Frozen Cut)', sku: 'FSH-TTS', quantity: 4, uom: 'kg', unitPrice: 9_500 },
    ],
  },
];

/** Map the CRM's internal status to words a buyer understands.
 *  'Approved' in particular is workflow language, not customer language. */
function toOrderState(crmStatus: SeedOrder['crmStatus'], isCredit?: boolean): OrderState {
  if (crmStatus === 'Voided') return 'Cancelled';
  if (crmStatus === 'Paid') return 'Paid';
  if (isCredit) return 'On credit';
  // Both 'Pending' and 'Approved' read as confirmed to a buyer: the order
  // exists and is being worked. The difference is internal workflow.
  return 'Confirmed';
}

/** The signed-in customer's orders, newest first. Identity comes from the
 *  session — never from an argument the client could change. */
export function ordersFor(customerId: string): CustomerOrder[] {
  return SEED_ORDERS
    .filter((o) => o.customerId === customerId)
    .map<CustomerOrder>((o) => {
      const lines = o.lines.map((l) => ({
        name: l.name, sku: l.sku, quantity: l.quantity, uom: l.uom,
        unitPrice: l.unitPrice, lineTotal: l.quantity * l.unitPrice,
      }));
      return {
        id: o.id,
        reference: o.id.replace('sale-', 'FF-'),
        date: o.date,
        amount: lines.reduce((a, l) => a + l.lineTotal, 0),
        amountPaid: o.amountPaid,
        state: toOrderState(o.crmStatus, o.isCredit),
        deliveryStatus: o.deliveryStatus,
        channel: o.channel,
        lines,
      };
    })
    .sort((a, b) => +new Date(b.date) - +new Date(a.date));
}


/* ─────────── Credit ───────────
 * GET /me/credit in production, scoped to the session. The projection drops
 * creditLimit, flagged and flagReason — see lib/types.ts.
 */

interface SeedCredit {
  id: string;
  customerId: string;
  originalAmount: number;
  dateIssued: string;
  dueDate?: string;
  payments: { id: string; date: string; amount: number; method?: string }[];
}

const SEED_CREDITS: SeedCredit[] = [
  {
    id: 'cr-301', customerId: 'cust-001', originalAmount: 296_000,
    dateIssued: '2026-10-22', dueDate: '2026-11-21',
    payments: [{ id: 'cp-1', date: '2026-10-22', amount: 100_000, method: 'Transfer' }],
  },
  {
    id: 'cr-288', customerId: 'cust-002', originalAmount: 180_000,
    dateIssued: '2026-09-05', dueDate: '2026-10-05',
    payments: [{ id: 'cp-2', date: '2026-09-20', amount: 60_000, method: 'Transfer' }],
  },
];

/** The signed-in customer's credit, newest first. Empty for anyone who has
 *  never bought on credit — and those customers never see the screen. */
export function creditFor(customerId: string): CreditSummary[] {
  const today = Date.now();
  return SEED_CREDITS
    .filter((c) => c.customerId === customerId)
    .map<CreditSummary>((c) => {
      let running = c.originalAmount;
      const payments = c.payments
        .slice()
        .sort((a, b) => +new Date(a.date) - +new Date(b.date))
        .map((p) => {
          running -= p.amount;
          return { id: p.id, date: p.date, amount: p.amount, method: p.method, balanceAfter: running };
        });
      const owed = running;
      // Overdue is a date fact, not a judgement — the CRM's own flags stay
      // in the CRM.
      const status: CreditSummary['status'] = owed <= 0
        ? 'Clear'
        : c.dueDate && new Date(c.dueDate).getTime() < today ? 'Overdue' : 'Pending';
      return {
        id: c.id,
        amountOwed: Math.max(0, owed),
        originalAmount: c.originalAmount,
        dateIssued: c.dateIssued,
        dueDate: c.dueDate,
        status,
        payments: payments.reverse(),
      };
    })
    .sort((a, b) => +new Date(b.dateIssued) - +new Date(a.dateIssued));
}

/** Demo numbers, surfaced in the UI so the prototype is explorable.
 *  Delete this with the seed when the real API lands. */
export const DEMO_NUMBERS = SEED.map((c) => ({
  phone: c.phone,
  name: c.name,
  tier: deriveTier(c.totalSpent, c.totalOrders),
}));
