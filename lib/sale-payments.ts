/**
 * Split payments (crm-pos-be specs/pos-split-payments.md): a till sale can be paid in parts, such as
 * cash and a transfer. The sale stores each part in `payments` (naira) and its payment_type is "Mixed"
 * when more than one method was used. Older sales have no parts: their payment_type says it all.
 */
import { formatMoney } from './format';

export const MIXED_PAYMENT_TYPE = 'Mixed';

export type SalePayment = {
  method: string;
  amount: number;
  reference?: string;
  channel?: 'manual' | 'moniepoint' | 'review';
  confirmedByName?: string;
  at?: string;
};

export type ApiSalePayment = {
  method?: string | null;
  amount?: number | null;
  reference?: string | null;
  channel?: string | null;
  confirmed_by_name?: string | null;
  at?: string | null;
};

const CHANNELS = ['manual', 'moniepoint', 'review'] as const;

export function mapSalePayments(raw: ApiSalePayment[] | null | undefined): SalePayment[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  return raw.map((p) => ({
    method: p.method || 'Unknown',
    amount: Number(p.amount) || 0,
    reference: p.reference || undefined,
    channel: CHANNELS.find((c) => c === p.channel),
    confirmedByName: p.confirmed_by_name || undefined,
    at: p.at || undefined,
  }));
}

/** How the part was confirmed, in words for the sale detail. */
export const PAYMENT_CHANNEL_LABEL: Record<NonNullable<SalePayment['channel']>, string> = {
  manual: 'Counted at the till',
  moniepoint: 'Moniepoint terminal',
  review: 'Checked by a reviewer',
};

/** True when the sale was paid in more than one part. */
export const isSplitSale = (sale: { payments?: SalePayment[] }) => (sale.payments?.length ?? 0) > 1;

/** "Cash ₦2,000 + Transfer ₦3,000" for a split sale, else the payment type. */
export function salePaymentSummary(sale: { paymentType?: string; payments?: SalePayment[] }): string | undefined {
  if (!isSplitSale(sale)) return sale.paymentType;
  return sale.payments!.map((p) => `${p.method} ${formatMoney(p.amount)}`).join(' + ');
}
