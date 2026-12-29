/** A link to Credits that keeps the location chosen on the page it is on (?loc=), so the figures match. */
export function creditsHref(params: { customer?: string; overdue?: '1' }, location: string | null): string {
  const qs = new URLSearchParams(params);
  if (location) qs.set('loc', location);
  const query = qs.toString();
  return query ? `/credits?${query}` : '/credits';
}
