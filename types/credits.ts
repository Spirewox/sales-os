import { PaymentTerms } from '@/types';

export type CreditStatus = 'Pending' | 'Overdue' | 'Clear' | 'Voided';

export interface CreditPayment {
  id: string;
  date: string;
  amount: number;
  method?: 'Cash' | 'Transfer' | 'POS' | 'Write-off';
  /** 'write_off' when a balance under ₦1 was cleared without a payment. */
  kind?: 'payment' | 'write_off';
  recordedBy?: string;
  recordedByName?: string;
  note?: string;
  referenceId?: string;
  balanceAfter: number;
}

export interface DueDateExtension {
  previousDueDate: string;
  newDueDate: string;
  extendedAt: string;
  extendedByName: string;
  reason?: string;
}

export interface LinkedSale {
  id: string;
  date: string;
  amount: number;
  paymentMode: string;
  productDetails?: string;
  productName?: string;
  quantity?: number;
  unit?: string;
}

/** Per-sale credit item — one credit record per credit sale */
export interface SaleCreditRecord {
  id: string;
  customerId: string;
  customerName: string;
  sale: LinkedSale;
  originalAmount: number;
  amountOwed: number;
  dateIssued: string;
  dueDate: string;
  lastPaymentDate?: string;
  status: CreditStatus;
  paymentTerms?: PaymentTerms | string;
  extensionCount: number;
  flagged?: boolean;
  flagReason?: string;
  /** The open review on this item; payments and changes are paused while set. */
  reviewId?: string | null;
  /** Set while archived: still owed, but out of every figure and closed to payments until restored. */
  archived?: { on: string; byName?: string; reason?: string } | null;
  payments: CreditPayment[];
  dueDateExtensions: DueDateExtension[];
}

/** Customer-grouped row for credits main page */
export interface CreditCustomerSummary {
  customerId: string;
  customerName: string;
  totalOutstanding: number;
  openCreditCount: number;
  overdueCount: number;
  oldestDueDate: string | null;
  flaggedCount: number;
  /** Optional: only present when the summary endpoint returns them. */
  phone?: string;
  overdueAmount?: number;
  lastPaymentDate?: string | null;
  dueThisWeekCount?: number;
  dueThisWeekAmount?: number;
  /** What they owe, split by the outlet each sale was recorded at. */
  outlets: OutletCredit[];
}

export interface OutletCredit {
  hubId: string;
  totalOutstanding: number;
  openCreditCount: number;
  overdueCount: number;
}

export interface CreditSummaryMetrics {
  totalOutstanding: number;
  overdueItemCount: number;
  customersWithCredit: number;
  flaggedCount: number;
  avgDaysOverdue: number;
}
