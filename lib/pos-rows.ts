/** One row from `pos/operations/{section}`; each section fills a different subset. */
export type PosRow = {
  _id: string; hub: string; device_id?: string; label?: string; registered?: boolean; revoked?: boolean;
  client_sale_id?: string; client_shift_id?: string; cashier_id?: string; cashier_name?: string; kind?: string; status?: string;
  total_kobo?: number; createdAt?: string; opened_at?: string; closed_at?: string; last_seen?: string; variance?: number;
  receipt?: { lines?: { name: string; qty: number; lineTotal: number }[]; receiptPayment?: { checkoutReference?: string; provider?: string; actualMethod?: string } };
  checkoutReference?: string;
  /** Transactions: the money taken. The customer handed over amount + overpaid; credit is not a payment. */
  payments?: { method: string; amount_kobo: number; overpaid_kobo: number }[] | null;
  /** Everything the customer handed over, extra included. Null when nothing recorded it; absent on refunds and voids. */
  paid_kobo?: number | null;
  overpaid_kobo?: number;
  /** What became of the extra: still to give back (open), given back, or kept for the customer. */
  overpaid_state?: string | null;
  payment_mode?: 'full_payment' | 'partial_credit' | 'full_credit';
  /** What the sale left owed when it was made. Repaying it later does not change it. */
  credit_kobo?: number;
  review_reason?: string; evidence?: { amountKobo?: number; terminalSerial?: string; reference?: string; transactionReference?: string };
};

export const rowReference = (row: PosRow) =>
  row.client_sale_id || row.label || row.client_shift_id || row.evidence?.reference || row.device_id || row._id;

/** The credit tag for a transaction, or null when it was not a credit sale. */
export const creditTag = (row: Pick<PosRow, 'payment_mode'>) =>
  row.payment_mode === 'full_credit' ? 'Credit' : row.payment_mode === 'partial_credit' ? 'Part credit' : null;

/** What became of money paid over the total. */
export const overpaidStateLabel = (state?: string | null) =>
  state === 'given_back' ? 'Given back' : state === 'kept' ? 'Kept for the customer' : 'To give back';

export const rowMethod = (row: PosRow) => row.receipt?.receiptPayment?.actualMethod || row.receipt?.receiptPayment?.provider || '-';
