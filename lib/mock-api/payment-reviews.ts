/**
 * Mock till payments sent for review, for the dev mock API (no backend). A decision moves the review
 * to "deciding" and, like the POS worker, applies it a moment later.
 */
import type { ApiPaymentReview, PaymentReviewAction, PaymentReviewState } from '@/lib/payment-reviews';

type Me = { id: string; name: string; role?: string };
type Stored = Omit<ApiPaymentReview, 'can_decide' | 'cannot_decide_reason'> & { submitted_by: string };

const OPEN: PaymentReviewState[] = ['waiting', 'deciding', 'rejected'];

export function createPaymentReviewStore(hub: { id: string; name: string } | undefined) {
  const now = Date.now();
  const at = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();
  const base = {
    hub_id: hub?.id ?? null, hub_name: hub?.name ?? 'Lekki', total_kobo: 2_195_050, open_submission_id: null, pending_decision: null, error: null,
    lines: [
      { name: 'Chicken wings, 10kg carton', unit: 'Carton', qty: 1, unit_price_kobo: 1_800_000, discount_kobo: 0, line_total_kobo: 1_800_000 },
      { name: 'Turkey gizzard', unit: 'kg', qty: 2.5, unit_price_kobo: 158_020, discount_kobo: 0, line_total_kobo: 395_050 },
    ],
    attempts: [{ id: 'att1', provider: 'moniepoint', method: 'card', status: 'failed', amount_kobo: 2_195_050, merchant_reference: 'MP-8F21C0', provider_reference: null, terminal_serial: 'P260032', created_at: at(48), paid_at: null }],
  };
  const reviews: Stored[] = [
    {
      ...base, id: 'pr_seed_1', sale_ref: 'LEK-T1-0042', created_at: at(50), cashier_name: 'Bisi Ade', customer_name: 'Mama Put Kitchen',
      amount_due_kobo: 2_195_050, method: 'Transfer', reference: 'FT26350ABC91', has_photo: true, state: 'waiting', submission_count: 2,
      opened_at: at(45), updated_at: at(5), submitted_by: 'cashier-1',
      submissions: [
        { id: 's1', method: 'Transfer', amount_kobo: 2_195_050, reference: 'FT26350ABC90', note: null, has_photo: false, submitted_by_name: 'Bisi Ade', submitted_at: at(45), decision: 'rejected', decision_reason: 'No transfer with this reference in the bank app.', decided_by_name: 'Seun Ola', decided_at: at(30) },
        { id: 's2', method: 'Transfer', amount_kobo: 2_195_050, reference: 'FT26350ABC91', note: 'Customer showed the debit alert', has_photo: true, submitted_by_name: 'Bisi Ade', submitted_at: at(5), decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
      ],
    },
    {
      ...base, id: 'pr_seed_2', sale_ref: 'LEK-T2-0107', created_at: at(200), cashier_name: 'Tayo Bello', customer_name: null,
      amount_due_kobo: 850_000, total_kobo: 850_000, method: 'Card', reference: null, has_photo: true, state: 'approved', submission_count: 1,
      opened_at: at(190), updated_at: at(150), submitted_by: 'cashier-2', attempts: [],
      lines: [{ name: 'Beef, boneless', unit: 'kg', qty: 1, unit_price_kobo: 850_000, discount_kobo: 0, line_total_kobo: 850_000 }],
      submissions: [{ id: 's1', method: 'Card', amount_kobo: 850_000, reference: null, note: null, has_photo: true, submitted_by_name: 'Tayo Bello', submitted_at: at(190), decision: 'approved', decision_reason: null, decided_by_name: 'Seun Ola', decided_at: at(150) }],
    },
  ];

  const view = (r: Stored, me: Me): ApiPaymentReview => {
    const open = r.state === 'waiting' ? r.submissions.at(-1) : undefined;
    const own = r.submitted_by === me.id && me.role !== 'Company Admin';
    return { ...r, open_submission_id: open?.id ?? null, can_decide: !!open && !own, cannot_decide_reason: !open ? 'not_waiting' : own ? 'own_submission' : null };
  };

  return {
    list(q: URLSearchParams) {
      const state = q.get('state') ?? 'open';
      const term = (q.get('q') ?? '').toLowerCase();
      const rows = reviews
        .filter((r) => (state === 'all' ? true : state === 'open' ? OPEN.includes(r.state) : r.state === state))
        .filter((r) => !term || [r.sale_ref, r.cashier_name, r.customer_name, r.reference].some((v) => v?.toLowerCase().includes(term)));
      const limit = Number(q.get('limit') ?? 25);
      const page = Number(q.get('page') ?? 1);
      return { data: rows.slice((page - 1) * limit, page * limit), meta: { page, limit, total: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / limit)) } };
    },
    get(id: string, me: Me) {
      const r = reviews.find((x) => x.id === id);
      return r ? { status: 200, data: { data: view(r, me) } } : { status: 404, data: { message: 'Payment review not found' } };
    },
    decide(id: string, body: { action?: PaymentReviewAction; submissionId?: string; reason?: string }, me: Me) {
      const r = reviews.find((x) => x.id === id);
      if (!r) return { status: 404, data: { message: 'Payment review not found' } };
      const action = body.action;
      if (!action) return { status: 400, data: { message: 'Choose approve, reject or cancel' } };
      if (action !== 'approve' && !body.reason?.trim()) return { status: 400, data: { message: action === 'reject' ? 'Say why the payment is rejected.' : 'Say why the sale is cancelled.' } };
      const sub = r.submissions.find((s) => s.id === body.submissionId);
      if (r.state !== 'waiting' || !sub || sub.decision) return { status: 409, data: { message: 'Someone already decided this payment' } };
      r.state = 'deciding';
      r.pending_decision = { action };
      // The POS worker applies it within about a second.
      setTimeout(() => {
        sub.decision = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled';
        sub.decision_reason = body.reason?.trim() || null;
        sub.decided_by_name = me.name;
        sub.decided_at = new Date().toISOString();
        r.state = sub.decision;
        r.pending_decision = null;
        r.updated_at = sub.decided_at;
      }, 2_000);
      const messages = { approve: 'Approved. The sale is being recorded.', reject: 'Rejected. The till is asked to send the payment again; the stock stays held.', cancel: 'Sale cancelled. The held stock is being released and no sale is recorded.' };
      return { status: 200, data: { message: messages[action], data: view(r, me) } };
    },
  };
}

/** A stand-in receipt image for the mock photo endpoint. */
export function mockReceiptPhoto(): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><rect width="360" height="640" fill="currentColor" fill-opacity="0.05"/><text x="24" y="60" font-family="sans-serif" font-size="22" fill="currentColor">Transfer successful</text><text x="24" y="110" font-family="monospace" font-size="18" fill="currentColor" fill-opacity="0.8">NGN 21,950.50</text><text x="24" y="150" font-family="monospace" font-size="16" fill="currentColor" fill-opacity="0.8">Ref FT26350ABC91</text><text x="24" y="600" font-family="sans-serif" font-size="12" fill="currentColor" fill-opacity="0.55">Mock receipt photo</text></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}
