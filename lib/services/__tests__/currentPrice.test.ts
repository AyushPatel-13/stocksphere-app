import { test } from "node:test";
import assert from "node:assert/strict";

import { createLiveQuoteLoader } from "@/lib/apis/upstoxLive";
import { createHistoryLoader, currentPrice, resolveAsset } from "../history";
import { toOverviewRow } from "../indexOverview";
import { toWatchlistRow } from "../watchlistRows";

/** One current price for an Indian listing: the quote's, on every screen. */

const at = (iso: string) => Date.parse(iso);
const bar = (iso: string, c: number) => ({ t: at(iso), o: null, h: null, l: null, c, v: 100 });

// HDFCBANK on 1 Dec 2026: Yahoo's last 1-minute bar said 874.20 while Upstox's last trade was 868.05.
const series = {
  name: null, currency: "INR", exchangeTimezone: "Asia/Kolkata", previousClose: 874.3, fiftyTwoWeekHigh: null, fiftyTwoWeekLow: null,
  regularMarketPrice: 874.2, regularMarketVolume: 1000, marketTime: "2026-12-01T09:58:05.000Z", sessionStart: null, sessionEnd: null,
  candles: [bar("2026-12-01T03:45:00Z", 872), bar("2026-12-01T09:58:00Z", 874.2)],
};
const deps = (live: { price: number; time: string } | null | "fails") => {
  const asked: string[] = [];
  return {
    asked,
    getYahooSeries: (async (_s: string, _r: string, interval: string) => (interval === "1d" ? { ...series, candles: [bar("2026-11-30T03:45:00Z", 874.3)] } : series)) as never,
    getUpstoxDaily: async () => null,
    getUpstoxLive: async (asset: { symbol: string }) => {
      asked.push(asset.symbol);
      if (live === "fails") throw new Error("429");
      return live;
    },
    now: () => at("2026-12-01T10:08:00Z"),
  };
};
const live = { price: 868.05, time: "2026-12-01T09:58:05.217Z" };

test("an Indian stock's rows use the quote's price and change, not the last chart bar", async () => {
  const history = await createHistoryLoader(deps(live))(resolveAsset("stock", "HDFCBANK")!, "1d");
  assert.deepEqual(history?.live, live);
  assert.equal(currentPrice(history), 868.05);
  const row = toWatchlistRow("HDFCBANK", history);
  assert.deepEqual([row.price, row.change?.toFixed(2), row.source, row.asOf], [868.05, "-6.25", "Upstox", live.time]);
  assert.equal(row.spark.at(-1), 868.05);
  // The chart's bars are left as the source reported them.
  assert.equal(history?.candles.at(-1)?.c, 874.2);

  const index = await createHistoryLoader(deps({ price: 84483.08, time: live.time }))(resolveAsset("index", "SENSEX")!, "1d");
  const overview = toOverviewRow({ name: "SENSEX", symbol: "SENSEX", category: "indian" } as never, index);
  assert.equal(overview.price, 84483.08);
});

test("without a usable quote the last bar stays the price", async () => {
  // Upstox down, no answer, or a quote from another day than the bars (a new session Yahoo hasn't started).
  for (const answer of [null, "fails", { price: 900, time: "2026-12-02T03:50:00Z" }] as const) {
    const history = await createHistoryLoader(deps(answer))(resolveAsset("stock", "HDFCBANK")!, "1d");
    assert.equal(history?.live, null);
    assert.equal(currentPrice(history), 874.2);
    assert.equal(toWatchlistRow("HDFCBANK", history).source, "Yahoo");
  }
  assert.equal(currentPrice(null), null);
});

test("US stocks, BSE charts and longer ranges never ask Upstox", async () => {
  const d = deps(live);
  const load = createHistoryLoader(d);
  await load(resolveAsset("stock", "AAPL")!, "1d");
  await load(resolveAsset("stock", "HDFCBANK.BO")!, "1d");
  await load(resolveAsset("stock", "HDFCBANK")!, "1y");
  assert.deepEqual(d.asked, []);
});

test("quotes asked for together go to Upstox as one call", async () => {
  const calls: string[][] = [];
  const quote = (token: string, last_price: number) => ({ instrument_token: token, last_price, last_trade_time: String(at("2026-12-01T09:58:05Z")) });
  const load = createLiveQuoteLoader(async (keys) => {
    calls.push(keys);
    return { data: { a: quote("NSE_EQ|A", 10), b: quote("NSE_EQ|B", 20) } };
  }, 5);
  const [a, b, again, missing] = await Promise.all([load("NSE_EQ|A"), load("NSE_EQ|B"), load("NSE_EQ|A"), load("NSE_EQ|C")]);
  assert.deepEqual(calls, [["NSE_EQ|A", "NSE_EQ|B", "NSE_EQ|C"]]);
  assert.deepEqual([a?.price, b?.price, again?.price, missing], [10, 20, 10, null]);
  assert.equal(await createLiveQuoteLoader(async () => null, 1)("NSE_EQ|A"), null);
  assert.equal(await createLiveQuoteLoader(async () => Promise.reject(new Error("down")), 1)("NSE_EQ|A"), null);
});
