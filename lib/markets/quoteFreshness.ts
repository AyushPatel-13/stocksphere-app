import { marketSession, type Market, type SessionCalendar } from "./session";

export type QuoteFreshness = "recent" | "may_be_stale" | "market_closed" | "unknown";
const OPEN_MAX_AGE = 20 * 60_000;
const CLOSED_MAX_AGE = 7 * 24 * 60 * 60_000;

/** A timestamp-based warning, not proof that a quote is real-time or the latest trade. */
export function quoteFreshness(
  timestamp: string | undefined, market: Market, now: number, calendar: SessionCalendar = {}
): QuoteFreshness {
  if (!timestamp || !Number.isFinite(now)) return "unknown";
  // A date-only provider value must not be advertised as a precise trade time.
  if (!/T\d{2}:\d{2}/.test(timestamp)) return "unknown";
  const at = Date.parse(timestamp);
  if (!Number.isFinite(at) || at > now + 60_000) return "unknown";
  const age = Math.max(0, now - at);
  const status = marketSession(market, now, calendar);
  if (status.scheduled === "open") return age > OPEN_MAX_AGE ? "may_be_stale" : "recent";
  return age > CLOSED_MAX_AGE ? "may_be_stale" : "market_closed";
}

export const FRESHNESS_LABELS: Record<QuoteFreshness, string> = {
  recent: "Recent quote",
  may_be_stale: "Quote may be stale",
  market_closed: "Market closed · last reported quote",
  unknown: "Quote time unknown",
};
