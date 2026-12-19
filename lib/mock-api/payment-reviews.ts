/**
 * Mock till payments sent for review, for the dev mock API (no backend). A decision moves the review
 * to "deciding" and, like the POS worker, applies it a moment later.
 */
import type { ApiPaymentReview, PaymentReviewAction, PaymentReviewState } from '@/lib/payment-reviews';
import type { ApiGiveBackRow } from '@/lib/cash-to-give-back';
import type { ApiUnfinishedRow } from '@/lib/unfinished-checkouts';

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
    // Split payment: ₦4,000 cash counted at the till, then two transfers sent for review. The first was a round
    // ₦5,050 for the ₦5,000 owed on it: ₦50 overpaid (crm-pos-be specs/pos-overpayment.md).
    {
      ...base, id: 'pr_seed_3', sale_ref: 'LEK-T1-0051', created_at: at(20), cashier_name: 'Bisi Ade', customer_name: 'Ada Obi',
      amount_due_kobo: 500_000, overpaid_kobo: 5_000, sent_kobo: 505_000, total_kobo: 1_000_000, due_kobo: 1_000_000, method: 'Transfer', reference: 'FT26352SPL1', has_photo: false, state: 'waiting', submission_count: 2,
      opened_at: at(15), updated_at: at(10), submitted_by: 'cashier-1', attempts: [],
      lines: [{ name: 'Chicken wings, 10kg carton', unit: 'Carton', qty: 1, unit_price_kobo: 1_000_000, discount_kobo: 0, line_total_kobo: 1_000_000 }],
      parts: [
        { id: 'p-cash', method: 'Cash', channel: 'manual', amount_kobo: 400_000, status: 'confirmed', reference: null, submission_id: null, confirmed_by_name: 'Bisi Ade', confirmed_at: at(16) },
        { id: 'p-t1', method: 'Transfer', channel: 'review', amount_kobo: 500_000, overpaid_kobo: 5_000, status: 'under_review', reference: 'FT26352SPL1', submission_id: 's1', confirmed_by_name: null, confirmed_at: null },
        { id: 'p-t2', method: 'Transfer', channel: 'review', amount_kobo: 100_000, status: 'under_review', reference: 'FT26352SPL2', submission_id: 's2', confirmed_by_name: null, confirmed_at: null },
      ],
      paid_kobo: 400_000, held_kobo: 600_000, remaining_kobo: 0,
      submissions: [
        { id: 's1', part_id: 'p-t1', method: 'Transfer', amount_kobo: 500_000, overpaid_kobo: 5_000, reference: 'FT26352SPL1', note: null, has_photo: false, submitted_by_name: 'Bisi Ade', submitted_at: at(15), decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
        { id: 's2', part_id: 'p-t2', method: 'Transfer', amount_kobo: 100_000, reference: 'FT26352SPL2', note: null, has_photo: false, submitted_by_name: 'Bisi Ade', submitted_at: at(10), decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
      ],
    },
    // Offline mode phase 4: taken with the network down, ₦2,000 cash plus a card payment whose receipt photo is still on the till.
    {
      ...base, id: 'pr_seed_4', sale_ref: 'LEK-T1-0060', created_at: at(95), cashier_name: 'Bisi Ade', customer_name: null,
      amount_due_kobo: 300_000, total_kobo: 500_000, due_kobo: 500_000, method: 'Card', reference: null, has_photo: false, state: 'waiting', submission_count: 1,
      opened_at: at(8), updated_at: at(8), submitted_by: 'cashier-1', attempts: [],
      offline: true, recorded_at: at(95), photo_pending: true,
      lines: [{ name: 'Beef, boneless', unit: 'kg', qty: 1, unit_price_kobo: 500_000, discount_kobo: 0, line_total_kobo: 500_000 }],
      parts: [
        { id: 'p-off-cash', method: 'Cash', channel: 'manual', amount_kobo: 200_000, status: 'confirmed', reference: null, submission_id: null, confirmed_by_name: 'Bisi Ade', confirmed_at: at(95) },
        { id: 'p-off-card', method: 'Card', channel: 'review', amount_kobo: 300_000, status: 'under_review', reference: null, submission_id: 's1', confirmed_by_name: null, confirmed_at: null },
      ],
      paid_kobo: 200_000, held_kobo: 300_000, remaining_kobo: 0,
      submissions: [
        { id: 's1', part_id: 'p-off-card', method: 'Card', amount_kobo: 300_000, reference: null, note: null, has_photo: false, offline: true, recorded_at: at(95), photo_pending: true,
          submitted_by_name: 'Bisi Ade', submitted_at: at(8), decision: null, decision_reason: null, decided_by_name: null, decided_at: null },
      ],
    },
  ];
  const giveBack: ApiGiveBackRow[] = [{
    id: 'gb_seed_1', sale_ref: 'LEK-T2-0099', hub_name: hub?.name ?? 'Lekki', customer_name: 'Kunle Ade', cashier_name: 'Tayo Bello', total_kobo: 1_200_000, amount_kobo: 500_000,
    parts: [{ method: 'Cash', amount_kobo: 500_000, reference: null, confirmed_by_name: 'Tayo Bello' }],
    cancelled_by_name: 'Seun Ola', reason: 'The transfer for the rest never arrived.', status: 'open', created_at: at(120),
    given_back_by_name: null, given_back_at: null, given_back_note: null,
  }, {
    // A round ₦13,000 by card for the ₦12,966.65 owed: the ₦33.35 overpaid, after the reviewer approved it.
    id: 'gb_seed_2', origin: 'overpaid', can_keep: true, approved_by_name: 'Seun Ola', sale_ref: 'LEK-T1-0060', hub_name: hub?.name ?? 'Lekki', customer_name: 'Mrs Atilola',
    cashier_name: 'Bisi Ade', total_kobo: 1_466_665, amount_kobo: 3_335,
    parts: [{ method: 'Card', amount_kobo: 3_335, sent_kobo: 1_300_000, reference: 'POS-88213', confirmed_by_name: 'Seun Ola' }],
    cancelled_by_name: null, reason: null, status: 'open', created_at: at(60), given_back_by_name: null, given_back_at: null, given_back_note: null,
  }];
  // Unfinished split sales: cash taken and the customer gone (over 30 minutes), and one with a Moniepoint request still live.
  const unfinishedBase = { hub_name: hub?.name ?? 'Lekki', cancel_requested: false, cancel_error: null, status: 'awaiting', payment_review_state: null };
  const unfinished: ApiUnfinishedRow[] = [
    {
      ...unfinishedBase, id: 'uc_seed_1', client_sale_id: 'LEK-T1-0107', cashier_name: 'Bisi Ade', customer_name: 'Mama Put Kitchen',
      total_kobo: 1_500_000, due_kobo: 1_500_000, paid_kobo: 500_000, remaining_kobo: 1_000_000, created_at: at(52),
      parts: [{ method: 'Cash', amount_kobo: 500_000, status: 'confirmed' }], stale: true, moniepoint_live: false, can_cancel: true,
    },
    {
      ...unfinishedBase, id: 'uc_seed_2', client_sale_id: 'LEK-T2-0111', cashier_name: 'Tayo Bello', customer_name: null,
      total_kobo: 800_000, due_kobo: 800_000, paid_kobo: 300_000, remaining_kobo: 0, created_at: at(6),
      parts: [{ method: 'Cash', amount_kobo: 300_000, status: 'confirmed' }, { method: 'Card', amount_kobo: 500_000, status: 'pending' }], stale: false, moniepoint_live: true, can_cancel: false,
    },
  ];

  const view = (r: Stored, me: Me): ApiPaymentReview => {
    const openSubs = r.state === 'waiting' ? r.submissions.filter((s) => !s.decision) : [];
    const own = r.submitted_by === me.id && me.role !== 'Company Admin';
    const open = openSubs[0];
    return {
      ...r, open_submission_id: open?.id ?? null, open_submission_ids: openSubs.map((s) => s.id),
      submissions: r.submissions.map((s) => ({ ...s, can_decide: openSubs.includes(s) && !own })),
      can_decide: !!open && !own, cannot_decide_reason: !open ? 'not_waiting' : own ? 'own_submission' : null,
    };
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
      // As the API: a split sale's row names its other live parts.
      const withParts = rows.map((r) => {
        const open = r.submissions.find((s) => !s.decision) ?? r.submissions.at(-1);
        const other_parts = (r.parts ?? []).filter((p) => p.submission_id !== open?.id && ['confirmed', 'under_review', 'pending'].includes(p.status ?? ''))
          .map((p) => ({ method: p.method, amount_kobo: p.amount_kobo, status: p.status }));
        return { ...r, sale_total_kobo: r.total_kobo, other_parts };
      });
      return { data: withParts.slice((page - 1) * limit, page * limit), meta: { page, limit, total: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / limit)) } };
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
        r.pending_decision = null;
        r.updated_at = sub.decided_at;
        const part = r.parts?.find((p) => p.submission_id === sub.id);
        if (part) part.status = action === 'approve' ? 'confirmed' : action === 'reject' ? 'rejected' : 'cancelled';
        const stillOpen = r.submissions.some((s) => !s.decision);
        // Split: another part still waiting keeps the review open.
        r.state = action !== 'cancel' && stillOpen ? 'waiting' : sub.decision;
        if (r.parts) {
          if (action === 'cancel') r.parts.forEach((p) => { if (p.status === 'under_review') p.status = 'cancelled'; });
          const sum = (st: string) => r.parts!.filter((p) => p.status === st).reduce((a, p) => a + p.amount_kobo, 0);
          r.paid_kobo = sum('confirmed');
          r.held_kobo = sum('under_review') + sum('pending');
          r.remaining_kobo = Math.max(0, (r.due_kobo ?? r.total_kobo) - r.paid_kobo - r.held_kobo);
          if (action === 'cancel' && r.paid_kobo > 0) {
            giveBack.unshift({
              id: `gb_${r.id}`, sale_ref: r.sale_ref, hub_name: r.hub_name, customer_name: r.customer_name, cashier_name: r.cashier_name, total_kobo: r.total_kobo, amount_kobo: r.paid_kobo,
              parts: r.parts.filter((p) => p.status === 'confirmed').map((p) => ({ method: p.method, amount_kobo: p.amount_kobo, reference: p.reference, confirmed_by_name: p.confirmed_by_name })),
              cancelled_by_name: me.name, reason: sub.decision_reason, status: 'open', created_at: sub.decided_at, given_back_by_name: null, given_back_at: null, given_back_note: null,
            });
          }
        }
      }, 2_000);
      const messages = { approve: 'Approved. The sale is being recorded.', reject: 'Rejected. The till is asked to send the payment again; the stock stays held.', cancel: 'Sale cancelled. The held stock is being released and no sale is recorded.' };
      return { status: 200, data: { message: messages[action], data: view(r, me) } };
    },
    unfinishedList() {
      return { data: unfinished, stale_count: unfinished.filter((u) => u.stale).length, can_cancel: true };
    },
    cancelUnfinished(id: string, body: { reason?: string }, me: Me) {
      const u = unfinished.find((x) => x.id === id);
      if (!u) return { status: 404, data: { message: 'Checkout not found' } };
      const reason = body.reason?.trim();
      if (!reason) return { status: 400, data: { message: 'Say why the sale is cancelled.' } };
      if (u.moniepoint_live) return { status: 409, data: { message: 'A Moniepoint payment is still in progress on the terminal. Wait for it to finish (up to 5 minutes) or check the terminal, then try again.' } };
      if (u.cancel_requested) return { status: 200, data: { message: 'This sale is already cancelled or being cancelled.', data: { id, cancel_requested: true } } };
      u.cancel_requested = true;
      u.can_cancel = false;
      // The POS worker applies it within seconds: the sale leaves the list and the money taken is owed back.
      setTimeout(() => {
        unfinished.splice(unfinished.indexOf(u), 1);
        const taken = (u.parts ?? []).filter((p) => p.status === 'confirmed');
        if (taken.length) {
          giveBack.unshift({
            id: `gb_${u.id}`, sale_ref: u.client_sale_id, hub_name: u.hub_name, customer_name: u.customer_name, cashier_name: u.cashier_name, total_kobo: u.total_kobo, amount_kobo: u.paid_kobo,
            parts: taken.map((p) => ({ method: p.method, amount_kobo: p.amount_kobo, reference: null, confirmed_by_name: u.cashier_name })),
            cancelled_by_name: me.name, reason, status: 'open', created_at: new Date().toISOString(), given_back_by_name: null, given_back_at: null, given_back_note: null,
          });
        }
      }, 2_000);
      return { status: 200, data: { message: 'Sale cancelled. The till releases the held stock and the money taken is listed to give back.', data: { id, cancel_requested: true } } };
    },
    giveBackList(q: URLSearchParams) {
      const state = q.get('state') ?? 'open';
      const rows = giveBack.filter((g) => state === 'all' || g.status === state);
      const open = giveBack.filter((g) => g.status === 'open');
      const limit = Number(q.get('limit') ?? 25);
      const page = Number(q.get('page') ?? 1);
      return {
        data: rows.slice((page - 1) * limit, page * limit), meta: { page, limit, total: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / limit)) },
        open: { count: open.length, amount_kobo: open.reduce((a, g) => a + g.amount_kobo, 0) }, can_mark: true,
      };
    },
    markGivenBack(id: string, body: { note?: string; outcome?: 'given_back' | 'kept' }, me: Me) {
      const g = giveBack.find((x) => x.id === id);
      if (!g) return { status: 404, data: { message: 'Record not found' } };
      const kept = body.outcome === 'kept';
      if (kept && !g.can_keep) return { status: 400, data: { message: 'Only an overpayment by a known customer can be kept for them. Give this money back.' } };
      if (g.status !== 'open') return { status: 409, data: { message: 'This money was already dealt with' } };
      Object.assign(g, { status: kept ? 'kept' : 'given_back', can_keep: false, given_back_by_name: me.name, given_back_at: new Date().toISOString(), given_back_note: body.note?.trim() || null });
      return { status: 200, data: { message: kept ? 'Kept for the customer.' : 'Marked as given back.', data: g } };
    },
  };
}

/** A stand-in receipt image for the mock photo endpoint. */
export function mockReceiptPhoto(): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><rect width="360" height="640" fill="currentColor" fill-opacity="0.05"/><text x="24" y="60" font-family="sans-serif" font-size="22" fill="currentColor">Transfer successful</text><text x="24" y="110" font-family="monospace" font-size="18" fill="currentColor" fill-opacity="0.8">NGN 21,950.50</text><text x="24" y="150" font-family="monospace" font-size="16" fill="currentColor" fill-opacity="0.8">Ref FT26350ABC91</text><text x="24" y="600" font-family="sans-serif" font-size="12" fill="currentColor" fill-opacity="0.55">Mock receipt photo</text></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}
