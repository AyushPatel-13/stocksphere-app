const HOUR = 3_600_000;
export type QuoteTime = { asOf: string | null; status: "timestamp_present" | "missing_or_invalid" | "future" | "older_than_72_hours" };

/** A transport fetch time is not a trade time. Require an explicitly zoned ISO
 * timestamp and a real calendar day. The 72h threshold is a disclosure only:
 * weekends and closures can legitimately produce an old last trade.
 */
export function assessQuoteTime(value: unknown, now: number): QuoteTime {
  if (typeof value !== "string" || !Number.isFinite(now) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    return { asOf: null, status: "missing_or_invalid" };
  }
  const d = Date.parse(value);
  const day = Date.parse(value.slice(0, 10));
  if (!Number.isFinite(d) || !Number.isFinite(day) ||
      new Date(day).toISOString().slice(0, 10) !== value.slice(0, 10) ||
      Number(value.slice(11, 13)) >= 24) return { asOf: null, status: "missing_or_invalid" };
  if (d > now) return { asOf: null, status: "future" };
  return { asOf: value, status: now - d > 72 * HOUR ? "older_than_72_hours" : "timestamp_present" };
}
