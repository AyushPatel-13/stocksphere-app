import { bareIndianSymbol, isBseListing, isIndianEquitySymbol } from "../data/instruments/india";
import { isValidSymbol } from "../validation/symbol";
import type { HoldingView } from "../client/holdings";
import type { NewsRegion } from "../news/types";

/** Use the same listing convention as the quote provider. Keep BSE separate. */
export function listingKey(raw: string): string | null {
  const symbol = raw.trim().toUpperCase();
  if (!isValidSymbol(symbol)) return null;
  if (isBseListing(symbol)) return `${bareIndianSymbol(symbol)}.BO`;
  if (symbol.endsWith(".NS") || isIndianEquitySymbol(symbol)) return `${bareIndianSymbol(symbol)}.NS`;
  return symbol;
}

export function followGroups(symbols: string[]) {
  const indianCompanies = new Set<string>();
  const nseListings = new Set<string>();
  const usListings = new Set<string>();
  for (const raw of symbols) {
    const key = listingKey(raw);
    if (!key) continue;
    if (key.endsWith(".NS") || key.endsWith(".BO")) {
      const bare = bareIndianSymbol(key);
      indianCompanies.add(bare);
      if (key.endsWith(".NS")) nseListings.add(bare);
    } else usListings.add(key);
  }
  return { indianCompanies, nseListings, usListings };
}

export type FollowGroups = ReturnType<typeof followGroups>;

/** Indian headlines are company-tagged, not an exchange-specific price signal.
 * Finnhub's US feed and earnings never match an Indian holding with the same ticker.
 */
export function matchesFollowedHeadline(region: NewsRegion, tags: string[], groups: FollowGroups): boolean {
  return Array.isArray(tags) && tags.some(raw => {
    if (typeof raw !== "string") return false;
    const s = raw.trim().toUpperCase();
    if (!isValidSymbol(s)) return false;
    return region === "india"
      ? groups.indianCompanies.has(bareIndianSymbol(s))
      : groups.usListings.has(s);
  });
}

export type ExposurePosition = { symbol: string; value: number; share: number };
export type ExposureGroup = { currency: string; total: number; positions: ExposurePosition[]; topThreeShare: number };
export type Exposure = { groups: ExposureGroup[]; unavailable: number; priced: number; totalRows: number };

/** Descriptive market-value concentration only (not a risk score).
 * Never combine currencies or use cost basis as a substitute for a missing quote.
 * Combine multiple lots of the same listing, but never NSE and BSE listings.
 */
export function portfolioExposure(holdings: HoldingView[]): Exposure {
  const buckets = new Map<string, Map<string, number>>();
  let unavailable = 0;
  let priced = 0;
  for (const row of holdings) {
    const key = listingKey(row.symbol);
    const currency = row.quote?.currency?.toUpperCase();
    const value = row.current;
    if (!key || !currency || !["INR", "USD"].includes(currency) ||
        (key.endsWith(".NS") || key.endsWith(".BO") ? currency !== "INR" : currency !== "USD") ||
        !Number.isFinite(row.quantity) || row.quantity <= 0 ||
        value === null || !Number.isFinite(value) || value <= 0) {
      unavailable++;
      continue;
    }
    const bucket = buckets.get(currency) ?? new Map<string, number>();
    const next = (bucket.get(key) ?? 0) + value;
    const total = [...bucket.values()].reduce((sum, v) => sum + v, 0) - (bucket.get(key) ?? 0) + next;
    if (!Number.isFinite(next) || !Number.isFinite(total)) {
      unavailable++;
      continue;
    }
    bucket.set(key, next);
    buckets.set(currency, bucket);
    priced++;
  }

  const groups = [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, bucket]) => {
    const total = [...bucket.values()].reduce((sum, v) => sum + v, 0);
    const positions = [...bucket.entries()].map(([symbol, value]) => ({ symbol, value, share: value / total * 100 }))
      .sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
    return { currency, total, positions, topThreeShare: positions.slice(0, 3).reduce((sum, item) => sum + item.share, 0) };
  });
  return { groups, unavailable, priced, totalRows: holdings.length };
}
