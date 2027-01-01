/** Provider numeric JSON is untrusted: blank, boolean and object are not zero. */
export function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  if (typeof value === "string" && !value.trim()) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}
export function positiveNumber(value: unknown): number | undefined {
  const n = finiteNumber(value);
  return n !== undefined && n > 0 ? n : undefined;
}
export function nonnegativeNumber(value: unknown): number | undefined {
  const n = finiteNumber(value);
  return n !== undefined && n >= 0 ? n : undefined;
}
/** Price and previous close are the authoritative pair when both are known.
 * Preserve a provider's rounded change if it agrees; reject contradictory
 * changes rather than rank an incorrect mover. Unknown remains undefined. */
export function sessionChange(price: number, previous: unknown, rawChange?: unknown, rawPercent?: unknown) {
  const previousClose = positiveNumber(previous);
  const reportedChange = finiteNumber(rawChange);
  const reportedPercent = finiteNumber(typeof rawPercent === "string" ? rawPercent.replace(/%$/, "").trim() : rawPercent);
  if (previousClose === undefined || !(price > 0)) {
    return { previousClose, change: reportedChange, changePercent: reportedPercent };
  }
  const expected = price - previousClose;
  const expectedPct = expected / previousClose * 100;
  const change = reportedChange !== undefined && Math.abs(reportedChange - expected) <= .011 ? reportedChange : expected;
  const changePercent = reportedPercent !== undefined && Math.abs(reportedPercent - expectedPct) <= .011 ? reportedPercent : expectedPct;
  return { previousClose, change, changePercent };
}
