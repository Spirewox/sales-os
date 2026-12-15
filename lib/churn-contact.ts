/**
 * Contact on the churn list. Contact is a feedback, enquiry or compensation logged after the
 * customer's last purchase (opening WhatsApp is not one). A contacted customer stays on the list,
 * since they still have not bought; they leave the default "Needs contact" view for 14 days and
 * come back after that if they still have not bought.
 */
export const CONTACT_QUIET_DAYS = 14;

export type ContactFilter = 'needs' | 'contacted' | 'all';

export const CONTACT_FILTER_OPTIONS: { value: ContactFilter; label: string }[] = [
  { value: 'needs', label: 'Needs contact' },
  { value: 'contacted', label: 'Contacted recently' },
  { value: 'all', label: 'All contact' },
];

export const parseContactFilter = (v: string | null): ContactFilter => (v === 'contacted' || v === 'all' ? v : 'needs');

export function contactedRecently(row: { lastContactAt?: string | null }, now = Date.now()): boolean {
  if (!row.lastContactAt) return false;
  const at = Date.parse(row.lastContactAt);
  return Number.isFinite(at) && now - at <= CONTACT_QUIET_DAYS * 86_400_000;
}

export function matchesContactFilter(row: { lastContactAt?: string | null }, filter: ContactFilter, now = Date.now()): boolean {
  if (filter === 'all') return true;
  return contactedRecently(row, now) === (filter === 'contacted');
}

export const contactKindLabel = (kind: string | null | undefined) =>
  kind === 'enquiry' ? 'Enquiry' : kind === 'compensation' ? 'Compensation' : kind === 'feedback' ? 'Feedback' : '';
