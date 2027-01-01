import { fromUpstox } from "../adapters/quote.adapter";
import { bareIndianSymbol, isBseListing } from "../data/instruments/india";
import type { NseListing } from "../apis/nseEquityMaster";
import type { AssetQuote } from "../types/quote";

type Instrument = { instrument_key: string };
type Lookup = (symbol: string) => Promise<Instrument | null>;
type FetchQuotes = (keys: string[]) => Promise<unknown>;
type Master = () => Promise<NseListing[] | null>;

/** The exchange's exact EQ listing maps to an Upstox instrument key by ISIN. */
export function nseKeys(listings: NseListing[]): Map<string, string> {
  const keys = new Map<string, string>();
  for (const listing of listings) {
    if (listing.series === "EQ" && /^IN[A-Z0-9]{9}[0-9]$/.test(listing.isin)) {
      keys.set(listing.symbol, `NSE_EQ|${listing.isin}`);
    }
  }
  return keys;
}

/** One batch, exact requested symbol identity, partial failures isolated. */
export async function loadIndianQuoteBatch(
  symbols: string[], lookup: Lookup, fetchQuotes: FetchQuotes, loadMaster?: Master
): Promise<AssetQuote[]> {
  const unique = [...new Set(symbols.filter(symbol => !isBseListing(symbol)).map(bareIndianSymbol).filter(Boolean))];
  if (!unique.length) return [];
  const master = loadMaster ? await loadMaster().catch(() => null) : null;
  const keys = nseKeys(master ?? []);
  const resolved = await Promise.all(unique.map(async symbol => {
    const key = keys.get(symbol) ?? (await lookup(symbol).catch(() => null))?.instrument_key;
    return { symbol, key };
  }));
  const instrumentKeys = [...new Set(resolved.flatMap(({ key }) => key ? [key] : []))];
  if (!instrumentKeys.length) return [];
  const data = await fetchQuotes(instrumentKeys).catch(() => null);
  if (!data) return [];
  return resolved.flatMap(({ symbol, key }) => {
    if (!key) return [];
    try {
      const quote = fromUpstox(data, key);
      if (!Number.isFinite(quote.price) || quote.price <= 0) return [];
      // The response may omit its symbol or name it differently. Identity is
      // already established by instrument_token, not by the display label.
      return [{ ...quote, symbol, source: "Upstox" }];
    } catch { return []; }
  });
}
