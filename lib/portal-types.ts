/**
 * The shapes of supplier portal responses (`portal/*`), shared by the mock API, the hooks and the screens.
 * Fields marked "partners only" never appear for a pay-up-front supplier.
 */
export type PortalTerms = 'upfront' | 'partner';
export type PriceComparisonPosition = 'lower' | 'same' | 'higher' | 'none';

export type PortalMe = {
  user: { id: string; name: string; email: string };
  supplier: { id: string; name: string; terms: PortalTerms; profileComplete: boolean };
};

/** What a supplier keeps up to date themselves: business, main contact and bank details. */
export type PortalProfile = {
  businessName: string;
  businessType?: string;
  address: string;
  registrationNumber?: string;
  tin?: string;
  contactPerson: string;
  phone: string;
  email: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  /** Everyone a bank change is emailed to. */
  alertEmails: string[];
};

export type PortalOverview = {
  unitsSold: number;
  stockLeft: number;
  /** Count and value: what we paid (pay up front) or the value at shelf price (partners). */
  deliveries: { count: number; value: number };
  trend: { month: string; units: number; salesValue?: number }[];
  /** Partners only: sales at shelf price, and what they earn (sales less commission). */
  salesValue?: number;
  earned?: number;
};

export type PortalDelivery = {
  id: string;
  date: string;
  productName: string;
  quantity: number;
  unit: string;
  location: string;
  kind: 'delivery' | 'return';
  /** What we paid per unit (pay up front) or the shelf price at the time (partners). */
  price: number;
  batch?: string;
  expiry?: string;
  reason?: string;
};

export type PortalProduct = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  stockLeft: number;
  stockByLocation: { location: string; stock: number }[];
  low: boolean;
  unitsSold: number;
  sellThrough: number;
  lastSold?: string;
  /** Shared with other suppliers: units and stock are this supplier's share. */
  estimated: boolean;
  /** Partners only: the commission agreed for this product. */
  commissionPct?: number;
  /** Partners only: the price it sells at. Less commission, this is `comparison.own`, what they earn per unit. */
  shelfPrice?: number;
  /** The lowest price another supplier gives us, and who that is (name only: never an id or a link). */
  comparison: { own: number; lowestOther: number | null; lowestSupplier?: string; position: PriceComparisonPosition };
};

export type PortalPerformance = {
  unitsSold: number;
  transactions: number;
  perMonth: number;
  lastSold?: string;
  sellThrough: number;
  bestSeller?: { name: string; units: number };
  trend: { month: string; units: number; salesValue?: number }[];
  byProduct: { name: string; unit: string; units: number; transactions: number; sellThrough: number; lastSold?: string; salesValue?: number; estimated: boolean }[];
};

export type PortalIssue = {
  id: string;
  date: string;
  type: string;
  severity: string;
  productName?: string;
  status: string;
  /** The note FudFarmer wrote for the supplier; the internal description never reaches the portal. */
  note?: string;
};
