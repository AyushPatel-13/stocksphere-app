import { fromUpstox } from "../adapters/quote.adapter";
import { getUpstoxQuotes } from "./upstox";

/**
 * The latest traded price of one Upstox instrument, with the time it traded:
 * the same figure the stock header and index strip show.
 *
 * Callers ask one instrument at a time (a watchlist loads each stock's
 * history separately), so requests made within a few milliseconds of each
 * other are sent to Upstox as one call, up to 200 instruments, to stay well
 * inside its rate limit. Any failure is null: the caller keeps the price it
 * already had.
 */

export type LiveQuote = { price: number; time: string };

const BATCH_MS = 25;
const BATCH_MAX = 200;

export function createLiveQuoteLoader(fetchQuotes: (keys: string[]) => Promise<unknown> = getUpstoxQuotes, batchMs: number = BATCH_MS) {
  let waiting = new Map<string, ((quote: LiveQuote | null) => void)[]>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    const batch = waiting;
    waiting = new Map();
    const keys = [...batch.keys()];
    if (keys.length === 0) return;
    const data = await fetchQuotes(keys).catch(() => null);
    for (const [key, resolvers] of batch) {
      let result: LiveQuote | null = null;
      if (data) {
        try {
          const quote = fromUpstox(data, key);
          // Without a trade time there's no telling which session the price is from.
          if (quote.price > 0 && quote.lastUpdated) result = { price: quote.price, time: quote.lastUpdated };
        } catch {
          // No quote for this instrument.
        }
      }
      resolvers.forEach((resolve) => resolve(result));
    }
  }

  return function getLiveQuote(instrumentKey: string): Promise<LiveQuote | null> {
    return new Promise((resolve) => {
      waiting.set(instrumentKey, [...(waiting.get(instrumentKey) ?? []), resolve]);
      if (waiting.size >= BATCH_MAX) void flush();
      else timer ??= setTimeout(() => void flush(), batchMs);
    });
  };
}

export const getUpstoxLiveQuote = createLiveQuoteLoader();
