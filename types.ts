import type { AppUser } from './types/api';

export enum CustomerType {
  B2C = 'B2C',
  B2B = 'B2B',
}

export const B2B_CATEGORIES = [
  'Roadside Business & Food Vendors',
  'Hospitality',
  'Schools',
  'Religious Bodies',
  'NGOs & Associations',
  'Retailers',
  'Education Institutions',
  'Event Planners',
  'Restaurants & Bars',
  'Hotels',
  'Catering Services',
  'Supermarkets',
  'Corporate / Offices',
] as const;

export const GENDERS = ['Male', 'Female'] as const;
export const FAMILY_TYPES = ['Monogamy', 'Polygamy', 'Nuclear', 'Extended'] as const;
export const MARITAL_STATUSES = ['Single', 'Married', 'Divorced', 'Widowed'] as const;
export const AGE_GROUPS = ['18-25', '26-35', '36-45', '46-60', '60+'] as const;
export const LIFESTYLE_TAGS = [
  'Health-Conscious',
  'Fitness-Oriented',
  'Diet-Restricted',
  'Organic Preference',
  'Convenience-Seeker',
  'Budget-Conscious',
] as const;
export const EMPLOYMENT_STATUSES = [
  'Self-Employed',
  'Privately Employed',
  'Civil Servant',
  'Business Owner',
  'Student',
  'Unemployed',
  'Retired',
] as const;
export const RELIGIONS = ['Christian', 'Muslim', 'Traditional', 'Other'] as const;

export enum Location {
  LAGOS = 'Lagos',
  IFE = 'Ife',
  NASARAWA = 'Nasarawa',
}

export type LocationType = 'hub' | 'rsp' | 'kitchen';
export type OwnershipType = 'RO' | 'RF';

export interface Hub {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  hubManagerId?: string;
  managerName?: string;
  isActive: boolean;
  createdDate: string;
  locationType: LocationType;
  parentHubId?: string | null;
  parentHubName?: string;
  childRspCount?: number;
  code?: string;
  ownershipType?: OwnershipType | null;
}

export enum SalesChannel {
  WALK_IN = 'Walk-In',
  DELIVERY = 'Delivery',
  PRE_ORDER = 'Pre-Order',
  POS = 'POS',
}

export enum DeliveryStatus {
  NOT_APPLICABLE = 'N/A',
  PENDING = 'Pending Dispatch',
  IN_TRANSIT = 'In Transit',
  DELIVERED = 'Delivered',
  CONFIRMED = 'Confirmed by Customer',
}


export enum FeedbackType {
  COMPLAINT = 'Complaint',
  SUGGESTION = 'Suggestion',
  APPRECIATION = 'Appreciation',
}

export enum Sentiment {
  POSITIVE = 'Positive',
  NEUTRAL = 'Neutral',
  NEGATIVE = 'Negative',
}

export enum CompensationCategory {
  PRODUCT = 'Product',
  MERCH = 'Merch',
  VOUCHER = 'Voucher',
  REFUND = 'Refund',
}

export enum TaskPriority {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
}

export enum TaskStatus {
  TODO = 'To Do',
  IN_PROGRESS = 'In Progress',
  DONE = 'Done',
}


export enum FeedbackPriority {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
  URGENT = 'Urgent',
}

export enum PaymentTerms {
  COD = 'Cash on Delivery',
  NET_7 = 'Net 7 Days',
  NET_14 = 'Net 14 Days',
  NET_30 = 'Net 30 Days',
}

export enum PaymentType {
  CASH = 'Cash',
  TRANSFER = 'Transfer',
  POS = 'POS',
}

export enum PaymentMode {
  FULL_PAYMENT = 'Full Payment',
  FULL_CREDIT = 'Full Credit',
  PARTIAL_CREDIT = 'Partial Credit',
}

export enum StockMovementType {
  PURCHASE = 'PURCHASE',
  SALE = 'SALE',
  ADJUSTMENT = 'ADJUSTMENT',
  TRANSFER = 'TRANSFER',
  RETURN = 'RETURN',
  /** Stock a Kitchen job used when cooking started; the reference is the job. */
  KITCHEN_USE = 'KITCHEN_USE',
}

/** How a movement type reads on screen: "Purchase", "Kitchen use". */
export function movementTypeLabel(type: StockMovementType | string): string {
  if (type === StockMovementType.KITCHEN_USE) return 'Kitchen use';
  return type.charAt(0) + type.slice(1).toLowerCase();
}

export type AuditChange = { field: string; before: string | number | boolean | null; after: string | number | boolean | null };

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  entityType: 'Inventory' | 'Sale' | 'Customer' | 'BulkUpload' | 'System';
  entityId?: string;
  details: string;
  location: string;
  category?: string;
  inventoryUpdate?: { sku: string; productName: string; changes: AuditChange[] };
  bulkUpload?: {
    domain?: string;
    importType?: string;
    fileName?: string;
    stage?: string;
    summary?: Record<string, unknown>;
    rows?: unknown[];
    results?: unknown[];
    rowCount?: number;
    resultCount?: number;
    rowsTruncated?: boolean;
    resultsTruncated?: boolean;
    importProgress?: { imported?: number; failed?: number };
  };
}

export const PREDEFINED_SEGMENTS = [
  'Retail Household',
  'Regular Repeater',
  'Institutional/Canteen',
  'Wholesale Carton',
  'Restaurant',
  'Hotel',
  'Catering',
  'VIP',
  'Staff',
];

export type ProductCategory =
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
  // Admins add their own in Settings → Units and categories.
  | (string & {});

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  unitOfMeasure: 'Cartons' | 'Units' | 'Kg' | 'Liters' | 'ml' | (string & {});
  minStockLevel: number;
  currentStock: number;
  avgUnitCost: number;
  baseSellingPrice: number;
  cartonPrice?: number;
  imageUrl?: string;
  cartonCost?: number;
  cartonWeight?: number;
  lastStockUpdate: string;
  location: string;
  hubId?: string;
  priceVersion?: string;
  supplier?: string;
  supplierId?: string;
  lastPurchasePrice?: number;
  isActive?: boolean;
  /** When the product was archived (isActive false), and by whom. */
  archivedAt?: string;
  archivedByName?: string;
  priceHistory?: { date: string; cost: number; price: number }[];
  isExpensed?: boolean;
  /** Stocked at a Kitchen only: never sold and never sent to an Outlet. */
  kitchenOnly?: boolean;
  /** For a count unit such as a pack: what one holds, e.g. 25 Kg. */
  sizeQty?: number;
  sizeUnit?: string;
  expenseMode?: 'percent' | 'count';
  expenseValue?: number;
  expenseCountUnit?: 'carton' | 'kg';
  expenseQty?: number;
  expenseValueAmount?: number;
}

export interface StockLog {
  id: string;
  date: string;
  itemId: string;
  itemName: string;
  type: StockMovementType;
  quantity: number;
  uom: string;
  unitCost: number;
  unitPrice: number;
  referenceId?: string;
  notes?: string;
  agentId: string;
  agentName?: string;
  batchNumber?: string;
  expiryDate?: string;
  supplier?: string;
  supplierId?: string;
  fromLocation?: string;
  toLocation?: string;
  reason?: string;
  itemSku?: string;
}

export type CreditGrade = 'A' | 'B' | 'C' | 'D' | 'F' | 'N/A';

export interface CreditPayment {
  id: string;
  date: string;
  amount: number;
  method?: 'Cash' | 'Transfer' | 'POS';
  recordedBy: string;
  recordedByName?: string;
  note?: string;
  referenceId?: string;
  balanceAfter: number;
}

export interface CreditRecord {
  id: string;
  customerId: string;
  customerName: string;
  amountOwed: number;
  originalAmount?: number;
  creditLimit?: number;
  dateIssued: string;
  dueDate?: string;
  lastPaymentDate?: string;
  status: 'Clear' | 'Pending' | 'Overdue' | 'Voided';
  repaymentTimelines?: number[];
  paymentTerms?: PaymentTerms;
  payments?: CreditPayment[];
  saleIds?: string[];
  customerType?: string;
  flagged?: boolean;
  flagReason?: string;
}

export interface Agent {
  restrictedHubIds?: string[] | null;
  id: string;
  name: string;
  email: string;
  username?: string;
  phone: string;
  role: string;
  location: string;
  joinedDate: string;
  avatar?: string;
  password?: string;
  /** False when the account is deactivated (API `is_active`). */
  isActive?: boolean;
  /** Every assigned location, primary first; `location` is the primary's name. */
  hubIds?: string[];
  hubNames?: string[];
}

export interface Task {
  id: string;
  title: string;
  description: string;
  assignedToId: string;
  assignedToName: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  createdBy: string;
}

/** One person at a business customer, reached on WhatsApp. One contact per business is primary. */
export interface CustomerContact {
  id: string;
  name: string;
  role?: string;
  phone: string;
  email?: string;
  isPrimary: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone: string;
  /** More numbers for the same person; other people are `contacts`. */
  otherPhones?: string[];
  type: CustomerType;
  location: string;
  companyName?: string;
  joinedDate: string;
  segments?: string[];
  totalOrders: number;
  totalSpent: number;
  /** YYYY-MM-DD of the latest non-voided sale at the viewer's outlets, when the API sends it. */
  lastPurchaseDate?: string;
  /** List rows: false when the customer is registered at, and has only bought at, other outlets. */
  atYourOutlets?: boolean;
  addedByAgentId?: string;
  addedByAgentName?: string;
  businessCategory?: string;
  /** Business customers: their people, primary first. The primary is also `name`, `phone` and `email`. */
  contacts?: CustomerContact[];
  businessAddress?: string;
  gender?: string;
  familyType?: string;
  maritalStatus?: string;
  ageGroup?: string;
  lifestyle?: string;
  employmentStatus?: string;
  jobType?: string;
  religion?: string;
}

export interface CustomerListSummary {
  total: number;
  b2b: number;
  b2c: number;
  repeat: number;
  totalRevenue: number;
  avgValue: number;
  ytdCustomers: number;
  newThisMonth: number;
  newLastMonth: number;
  newCustomersMomPct: number;
  retentionRate: number;
}

export interface CustomerListResult {
  items: Customer[];
  meta: { page: number; limit: number; total: number; totalPages: number; outletScoped?: boolean };
  summary: CustomerListSummary;
}

export interface SalesListSummary {
  revenue: number;
  profit?: number;
  count: number;
  avgOrder: number;
  creditCount: number;
  creditAmount: number;
  deliveryCount: number;
  revenueChange: number;
  profitChange: number;
  /** Quantity sold by unit, computed by the sales summary API. */
  unitsByUnit?: Record<string, number>;
}

export interface SalesListResult {
  items: Sale[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  summary: SalesListSummary;
}

export interface AuditLogListSummary {
  total: number;
  bulk: number;
  sales: number;
  inventory: number;
  customers: number;
}

export interface AuditLogListResult {
  items: AuditLog[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  summary: AuditLogListSummary;
}


/** One product of a sale that has several, with its own share of the money. */
export interface SaleLine {
  item: NonNullable<Sale['item']>;
  amount: number;
  discount: number;
  amountPaid: number;
  profitAmount: number;
  profitMargin: number;
  /** False when the list's product or category filter leaves this product out. */
  matches: boolean;
}

export interface Sale {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  discount?: number;
  profitMargin: number;
  profitAmount: number;
  date: string;
  createdAt?: string;
  updatedAt?: string;
  agentId: string;
  agentName: string;
  hubId?: string;
  hubName?: string;
  status: 'Pending' | 'Approved' | 'Paid' | 'Voided';
  item?: {
    productId?: string;
    productName?: string;
    quantity: number;
    unit?: string;
    saleUnit?: 'Carton' | 'Kg' | 'Liters' | 'ml';
    stockQuantity?: number;
    saleWeightKg?: number;
    category?: string;
    batchNumber?: string;
    batchAllocations?: { batchNumber: string; quantity: number; unitCost: number }[];
    unitCost?: number;
    unitPrice?: number;
  };
  /** Till sales of several products: each one. `item` is then the first. */
  lines?: SaleLine[];
  productDetails?: string;
  isCredit?: boolean;
  paymentTerms?: PaymentTerms;
  notes?: string;
  source?: 'crm' | 'pos' | 'kitchen';
  clientSaleId?: string;
  /** Made on a till while it was offline; date is when the till made it. */
  offline?: boolean;
  /** Offline sales: when the till recorded it, and when it reached the server. */
  recordedAt?: string;
  syncedAt?: string;
  /** Each time a review moved the sale to another day, oldest first. */
  dateChanges?: { from: string; to: string; byName?: string; at: string }[];
  channel?: SalesChannel;
  deliveryStatus?: DeliveryStatus;
  deliveryAddress?: string;
  customerPhone?: string;
  acceptanceConfirmed?: boolean;
  paymentType?: string;
  /** Split payments: each part of a till sale paid in more than one way (naira). */
  payments?: import('./lib/sale-payments').SalePayment[];
  /** Till sales: what the customer sent over the total (naira). Not part of amount or amountPaid. */
  overpaid?: number;
  paymentMode?: string;
  amountPaid?: number;
  /** Credit due date (YYYY-MM-DD) when the API returns one on the sale. */
  dueDate?: string;
}

export interface Feedback {
  id: string;
  customerId: string;
  customerName: string;
  type: FeedbackType;
  content: string;
  date: string;
  status: 'Open' | 'Resolved';
  sentiment?: Sentiment;
  priority?: FeedbackPriority;
  resolutionNote?: string;
  resolvedDate?: string;
  resolvedByAgentId?: string;
  resolvedByAgentName?: string;
}

export interface Compensation {
  id: string;
  customerId: string;
  customerName: string;
  reason: string;
  amount: number;
  date: string;
  status: 'Pending' | 'Approved' | 'Paid';
  category: CompensationCategory;
  recordedByAgentId?: string;
  recordedByAgentName?: string;
}

export type EnquiryCategory = 'Product Info' | 'Pricing' | 'Support' | 'Delivery' | 'Other';

export interface Enquiry {
  id: string;
  customerName: string;
  email: string;
  subject: string;
  message: string;
  date: string;
  status: 'Open' | 'Closed';
  category?: EnquiryCategory;
  resolution?: string;
  managedByAgentId?: string;
  managedByAgentName?: string;
}

export interface AuthContextType {
  user: AppUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  loading: boolean;
  error: boolean;
  refetch: () => void;
}

export enum SupplierBusinessType {
  FARM = 'Farm',
  DISTRIBUTOR = 'Distributor',
  WHOLESALER = 'Wholesaler',
  IMPORTER = 'Importer',
  ABATTOIR = 'Abattoir',
  MILL = 'Mill',
  MARKET = 'Market',
  OTHER = 'Other',
}

export enum SupplierIssueType {
  QUALITY = 'Quality',
  LATE_DELIVERY = 'Late Delivery',
  SHORT_DELIVERY = 'Short Delivery',
  WRONG_ITEM = 'Wrong Item',
  PRICING = 'Pricing',
  PACKAGING = 'Packaging',
  OTHER = 'Other',
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  businessName?: string;
  businessType?: SupplierBusinessType;
  location?: string;
  hubId?: string;
  address?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  categories?: ProductCategory[];
  paymentTerms?: PaymentTerms;
  leadTimeDays?: number;
  rating?: number;
  totalSpend?: number;
  isActive: boolean;
  notes?: string;
  createdDate: string;
  addedByAgentId?: string;
  addedByAgentName?: string;
}

export interface SupplierIssue {
  id: string;
  supplierId: string;
  supplierName: string;
  type: SupplierIssueType;
  severity: 'Low' | 'Medium' | 'High';
  description: string;
  date: string;
  status: 'Open' | 'Resolved';
  resolutionNote?: string;
  resolvedDate?: string;
  reportedByAgentId?: string;
  reportedByAgentName?: string;
  relatedItemId?: string;
  relatedStockLogId?: string;
}

export interface SupplierPurchasesResult {
  items: StockLog[];
  summary: {
    orderCount: number;
    totalSpend: number;
    avgOrder: number;
  };
}

