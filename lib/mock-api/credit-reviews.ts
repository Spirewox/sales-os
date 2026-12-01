/**
 * Mock flagged-credit reviews for the dev mock API (no backend). Keeps reviews in memory and marks
 * the credit as under review; approving clears the pause but applies no real change here.
 */
import { REVIEW_ACTIONS, REVIEW_REASONS, type ApiCreditReview, type ReviewActionKind, type ReviewReason } from '@/lib/credit-reviews';

type MockCredit = { id: string; customer_id: string; customer_name: string; amount_owed: number; review_id?: string | null; flagged?: boolean; flag_reason?: string };
type Me = { id: string; name: string; role?: string };
type Stored = ApiCreditReview & { raised_by: string };

const label = (kind: ReviewActionKind) => REVIEW_ACTIONS.find((a) => a.value === kind)?.label ?? kind;
const reasonLabel = (r: ReviewReason) => REVIEW_REASONS.find((x) => x.value === r)?.label ?? r;

export function createReviewStore(credits: MockCredit[]) {
  const reviews: Stored[] = [];
  const view = (r: Stored, me: Me): ApiCreditReview => ({
    ...r,
    raised_by_me: r.raised_by === me.id,
    can_decide: r.status === 'open' && (r.raised_by !== me.id || me.role === 'Company Admin'),
  });

  // One open review to start with, raised by someone else, so the list and drawer have something to show.
  const seedCredit = credits.find((c) => c.amount_owed > 0 && !c.flagged);
  if (seedCredit) {
    const id = 'review_seed_1';
    reviews.push({
      id, credit_id: seedCredit.id, sale_id: `sale_for_${seedCredit.id}`, customer_id: seedCredit.customer_id, customer_name: seedCredit.customer_name,
      amount_owed: seedCredit.amount_owed, reason: 'wrong_customer', reason_label: reasonLabel('wrong_customer'),
      note: 'Logged under the wrong Esther. The buyer was Esther B at Alade Market.',
      advised: { kind: 'move_to_customer', label: label('move_to_customer'), customer_name: 'Esther B' },
      status: 'open', raised_by: 'someone-else', raised_by_name: 'Seun Ola', raised_at: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    });
    seedCredit.review_id = id;
    seedCredit.flagged = true;
  }

  return {
    list(q: URLSearchParams, me: Me) {
      const status = q.get('status') ?? 'open';
      const creditId = q.get('credit_id');
      const rows = reviews.filter((r) => (status === 'all' || r.status === status) && (!creditId || r.credit_id === creditId));
      return { data: rows.map((r) => view(r, me)), can_review: true };
    },
    get(id: string, me: Me) {
      const r = reviews.find((x) => x.id === id);
      return r ? { status: 200, data: { data: view(r, me) } } : { status: 404, data: { message: 'Review not found' } };
    },
    raise(body: { credit_id?: string; reason?: ReviewReason; note?: string; advised?: { kind: ReviewActionKind; customer_id?: string; amount?: number; due_date?: string } }, me: Me) {
      const credit = credits.find((c) => c.id === body.credit_id);
      if (!credit) return { status: 404, data: { message: 'Credit record not found' } };
      if (credit.review_id) return { status: 409, data: { message: 'This credit already has an open review.' } };
      const id = `review_${reviews.length + 1}_${Date.now()}`;
      const r: Stored = {
        id, credit_id: credit.id, sale_id: `sale_for_${credit.id}`, customer_id: credit.customer_id, customer_name: credit.customer_name,
        amount_owed: credit.amount_owed, reason: body.reason ?? 'other', reason_label: reasonLabel(body.reason ?? 'other'), note: body.note ?? '',
        advised: { ...body.advised!, label: label(body.advised?.kind ?? 'other') },
        status: 'open', raised_by: me.id, raised_by_name: me.name, raised_at: new Date().toISOString(),
      };
      reviews.unshift(r);
      credit.review_id = id;
      credit.flagged = true;
      return { status: 200, data: { message: 'Credit flagged for review.', data: view(r, me) } };
    },
    decide(id: string, body: { decision?: 'approve' | 'reject'; action?: { kind: ReviewActionKind }; note?: string }, me: Me) {
      const r = reviews.find((x) => x.id === id);
      if (!r) return { status: 404, data: { message: 'Review not found' } };
      if (r.status !== 'open') return { status: 409, data: { message: 'This review has already been decided.' } };
      if (r.raised_by === me.id && me.role !== 'Company Admin') return { status: 403, data: { message: 'You raised this flag, so someone else has to decide it.' } };
      const credit = credits.find((c) => c.id === r.credit_id);
      if (credit) { credit.review_id = null; credit.flagged = false; }
      r.status = body.decision === 'reject' ? 'rejected' : 'approved';
      r.decided_by_name = me.name;
      r.decided_at = new Date().toISOString();
      r.decision_note = body.note;
      if (r.status === 'approved') {
        const kind = body.action?.kind ?? r.advised.kind;
        r.applied = { ...(body.action ?? r.advised), kind, label: label(kind) };
        r.outcome = `${label(kind)} (mock: nothing changed).`;
      }
      return { status: 200, data: { message: r.status === 'approved' ? r.outcome : 'Review rejected.', data: view(r, me) } };
    },
    cancel(id: string, me: Me) {
      const r = reviews.find((x) => x.id === id);
      if (!r || r.status !== 'open') return { status: 409, data: { message: 'Only an open review can be withdrawn.' } };
      const credit = credits.find((c) => c.id === r.credit_id);
      if (credit) { credit.review_id = null; credit.flagged = false; }
      r.status = 'cancelled';
      r.decided_by_name = me.name;
      r.decided_at = new Date().toISOString();
      return { status: 200, data: { message: 'Review withdrawn.', data: view(r, me) } };
    },
  };
}
