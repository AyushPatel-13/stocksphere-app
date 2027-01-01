import { test } from "node:test";
import assert from "node:assert/strict";
import { fromYahoo, fromAlphaVantage, fromTwelveData, fromUpstox } from "../../adapters/quote.adapter";
import { finiteNumber, sessionChange } from "../../adapters/marketNumbers";
import { normalizeUpstoxCandles } from "../../adapters/historical";
import { parseUpstoxRatioValue } from "../../adapters/financials";
import { normalizeHistorical } from "../../agent/normalizers/historical";
import { parseChartQuote, parseChartSeries } from "../../apis/yahooChart";
import { getMarketQuote } from "../market.provider";
import { loadIndianQuoteBatch } from "../indianQuoteBatch";
import { chartToAssetQuote, yahooTickerFor } from "../yahooFallback";
import { financialsProviderFor } from "../financials";
import { createHistoryLoader, resolveAsset } from "../../services/history";

test("empty, whitespace, booleans, arrays and invalid numerics are unknown, genuine zero stays zero", () => {
  for (const raw of [null, undefined, "", "  ", false, true, [], {}, Infinity, NaN, "N/A"]) {
    assert.equal(finiteNumber(raw), undefined);
  }
  assert.equal(finiteNumber("0"), 0);
  assert.equal(parseUpstoxRatioValue("%"), null);
  assert.equal(parseUpstoxRatioValue("0%"), 0);
});

test("all quote adapters preserve absent session fields, not false unchanged or zero volume", () => {
  const key = "NSE_EQ|TEST";
  const quotes = [
    fromYahoo({ price: 100 }),
    fromTwelveData({ close: "100", percent_change: " ", volume: false }),
    fromAlphaVantage({ "Global Quote": { "05. price": "100" } })!,
    fromUpstox({ data: { item: { instrument_token: key, last_price: 100 } } }, key),
  ];
  for (const q of quotes) {
    assert.equal(q.price, 100);
    for (const field of ["change", "changePercent", "previousClose", "open", "high", "low", "volume"] as const) {
      assert.equal(q[field], undefined, field);
    }
  }
  assert.equal(fromTwelveData({ close: "100", volume: "0" }).volume, 0);
});

test("contradictory provider session change is corrected using the previous close", () => {
  assert.deepEqual(sessionChange(110, 100, -2, -2), { previousClose: 100, change: 10, changePercent: 10 });
  assert.deepEqual(sessionChange(100, 100, 0, 0), { previousClose: 100, change: 0, changePercent: 0 });
  assert.equal(fromAlphaVantage({ "Global Quote": { "05. price": "110", "08. previous close": "100" } })?.changePercent, 10);
  assert.equal(sessionChange(100, 0).changePercent, undefined);
});

test("BSE aliases cannot accidentally price an NSE listing, including in a bulk basket", async () => {
  assert.equal(yahooTickerFor("tcs.bo"), "TCS.BO");
  assert.equal(resolveAsset("stock", "TCS.BSE")?.upstoxSymbol, null);
  assert.equal(resolveAsset("stock", "TCS.BO")?.upstoxSymbol, null);
  const calls: string[] = [];
  assert.deepEqual(await loadIndianQuoteBatch(["TCS.BSE", "TCS.BO"], async ticker => {
    calls.push(ticker); return null;
  }, async () => { throw Error("must not request NSE batch"); }), []);
  assert.equal(calls.length, 0);
  const q = await getMarketQuote("TCS.BSE", async () => { throw Error("no global fallback"); },
    async () => { throw Error("no global fallback"); }, async () => { throw Error("no global fallback"); },
    async ticker => {
      calls.push(ticker);
      return { symbol: "TCS.NS", price: 100, change: null, changePercent: null, open: null, high: null, low: null, previousClose: null, currency: "INR", marketTime: null };
    });
  assert.equal(q, null);
  assert.deepEqual(calls, ["TCS.BO"]);
});

test("wrong-currency or wrong-symbol fallback responses are rejected", () => {
  const q = { price: 100, change: null, changePercent: null, open: null, high: null, low: null, previousClose: null, currency: "USD", marketTime: null };
  assert.equal(chartToAssetQuote("TCS", q), null);
  assert.equal(chartToAssetQuote("AAPL", { ...q, symbol: "MSFT" }), null);
});

test("mismatched chart data cannot be used as BSE history", async () => {
  let upstoxCalls = 0;
  const series = parseChartSeries({ chart: { result: [{ meta: { symbol: "TCS.NS", currency: "INR" }, timestamp: [10], indicators: { quote: [{ close: [100] }] } }] } })!;
  const load = createHistoryLoader({ getYahooSeries: async () => series,
    getUpstoxDaily: async () => { upstoxCalls++; return null; }, now: () => 0 });
  assert.equal(await load(resolveAsset("stock", "TCS.BO")!, "1y"), null);
  assert.equal(upstoxCalls, 0);
});

test("invalid timestamps, duplicate bars, invalid OHLC and negative volumes cannot corrupt charts", () => {
  const response = { chart: { result: [{ meta: { regularMarketPrice: 100, previousClose: 0, regularMarketTime: 1e20 },
    timestamp: [3, 1, 3, 0, 1e20], indicators: { quote: [{ close: [20, 10, 22, 0, 0], high: [21, 1, 23], low: [19, 9, 21], volume: [3, -2, 4] }] } }] } };
  const q = parseChartQuote(response)!;
  assert.equal(q.change, null);
  assert.equal(q.marketTime, null);
  const series = parseChartSeries(response)!;
  assert.deepEqual(series.candles.map(c => [c.t, c.c]), [[1000, 10], [3000, 22]]);
  assert.equal(series.candles[0].h, null);
  assert.equal(series.candles[0].v, null);
});

test("malformed historical fields are not coerced into numeric zero", () => {
  assert.deepEqual(normalizeUpstoxCandles([["2026-09-25", " ", 110, 90, 100, 0]]).values, []);
  assert.deepEqual(normalizeHistorical({ values: [{ datetime: "2026-09-25", open: false, high: 110, low: 90, close: 100 }] }), []);
  assert.equal(normalizeUpstoxCandles([["2026-09-25", 100, 110, 90, 100, -5]]).values[0].volume, null);
});

test("financials attribution depends on listing, not on whether a quote happened to load", () => {
  for (const s of ["TCS", "tcs.ns", "TCS.BSE", "TCS.BO"]) assert.equal(financialsProviderFor(s), "Upstox");
  assert.equal(financialsProviderFor("AAPL"), "Finnhub");
});
