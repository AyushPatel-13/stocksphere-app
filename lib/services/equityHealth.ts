import { getUpstoxQuotes, searchUpstoxEquity } from "../apis/upstox";
import { upstoxCoolingDown } from "../apis/upstoxGate";
import { fromUpstox } from "../adapters/quote.adapter";

/** Known NSE listing from the checked-in NSE equity master fixture. */
const PROBE_KEY = "NSE_EQ|INE467B01029";
export type EquityProbe = {
  search: "ok" | "unavailable" | "wrong_instrument";
  quote: "ok" | "unavailable" | "invalid_quote";
  checkedAt: string;
  cooldown: boolean;
};
type Lookup = (symbol: string) => Promise<{ instrument_key?: string } | null>;
type FullQuote = (keys: string[]) => Promise<unknown>;

export function createEquityHealth(
  lookup: Lookup = searchUpstoxEquity,
  quote: FullQuote = getUpstoxQuotes,
  now: () => number = Date.now,
  cooling: () => boolean = upstoxCoolingDown
) {
  let cached: { at: number; value: EquityProbe } | null = null;
  let pending: Promise<EquityProbe> | null = null;
  async function run(): Promise<EquityProbe> {
    // Test search and full quote separately. Even a broken search should not
    // prevent diagnosing the actual quote endpoint with a known instrument.
    const [instrument, raw] = await Promise.all([
      Promise.resolve().then(() => lookup("TCS")).catch(() => null),
      Promise.resolve().then(() => quote([PROBE_KEY])).catch(() => null),
    ]);
    const search = !instrument?.instrument_key ? "unavailable" : instrument.instrument_key === PROBE_KEY ? "ok" : "wrong_instrument";
    let quoteStatus: EquityProbe["quote"] = raw ? "invalid_quote" : "unavailable";
    if (raw) {
      try {
        const price = fromUpstox(raw, PROBE_KEY).price;
        if (Number.isFinite(price) && price > 0) quoteStatus = "ok";
      } catch { /* not a usable quote */ }
    }
    const value: EquityProbe = { search, quote: quoteStatus, checkedAt: new Date(now()).toISOString(), cooldown: cooling() };
    cached = { at: now(), value };
    return value;
  }
  return function getEquityHealth(): Promise<EquityProbe> {
    if (cached && now() - cached.at < 300_000) return Promise.resolve(cached.value);
    pending ??= run().finally(() => { pending = null; });
    return pending;
  };
}
export const getEquityHealth = createEquityHealth();
