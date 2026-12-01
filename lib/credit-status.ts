/**
 * Naira rounded to the kobo, so float leftovers like 1.37e-12 read as 0. Same rule as the API's
 * money(): trim x*100 to 15 significant digits first (1.005 * 100 is 100.49999999999999), then
 * round half away from zero.
 */
export const toKobo = (n: number | undefined | null) => {
  const value = Number(n);
  if (!Number.isFinite(value) || value === 0) return 0;
  const kobo = Math.sign(value) * Math.round(Number((Math.abs(value) * 100).toPrecision(15)));
  return kobo === 0 ? 0 : kobo / 100;
};

/** A credit with nothing left to pay is cleared, even if the stored status lags behind. */
export function effectiveCreditStatus<S extends string>(status: S, amountOwed: number): S | 'Clear' {
  return toKobo(amountOwed) <= 0 && (status === 'Pending' || status === 'Overdue') ? 'Clear' : status;
}

/** A remaining balance below this many naira can be written off without a payment (matches the API). */
export const WRITE_OFF_LIMIT = 1;

/** True when an open credit owes less than WRITE_OFF_LIMIT, so its balance can be written off. */
export function canWriteOffBalance(status: string, amountOwed: number): boolean {
  const owed = toKobo(amountOwed);
  return (status === 'Pending' || status === 'Overdue') && owed >= 0 && owed < WRITE_OFF_LIMIT;
}

/** ₦ amount that keeps kobo when there are any: ₦1,050, ₦0.10, ₦50.35. */
export function formatNairaExact(n: number): string {
  const value = toKobo(n);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const digits = Number.isInteger(abs) ? 0 : 2;
  return `${sign}₦${abs.toLocaleString('en-NG', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
