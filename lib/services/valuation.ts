/** Shared valuation math. Callers must ensure all currency amounts use the same currency. */
type MaybeNumber = number | null | undefined;

const positive = (value: MaybeNumber): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export function marketCapFromShares(price: MaybeNumber, shares: MaybeNumber): number | null {
  if (!positive(price) || !positive(shares)) return null;
  const result = Math.round(price * shares);
  return positive(result) ? result : null;
}

/** Fiscal-year P/E, not a trailing-twelve-month or forward P/E. */
export function fiscalYearPe(marketCap: MaybeNumber, netIncome: MaybeNumber): number | null {
  if (!positive(marketCap) || !positive(netIncome)) return null;
  const result = marketCap / netIncome;
  return positive(result) ? result : null;
}
