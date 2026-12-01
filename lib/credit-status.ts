/** Money to the kobo, so float leftovers like 1.37e-12 read as 0. */
export const toKobo = (n: number | undefined | null) => Math.round((Number(n) || 0) * 100) / 100;

/** A credit with nothing left to pay is cleared, even if the stored status lags behind. */
export function effectiveCreditStatus<S extends string>(status: S, amountOwed: number): S | 'Clear' {
  return toKobo(amountOwed) <= 0 && (status === 'Pending' || status === 'Overdue') ? 'Clear' : status;
}
