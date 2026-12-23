import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyTrend, earningsYield } from "../research";
import { createHistoryLoader, resolveAsset } from "../history";

const series = (n: number) => Array.from({ length: n }, (_, i) => ({ t: i * 86400000, c: i + 1 }));

test("averages use the latest distinct sessions in chronological order", () => {
  const bars = series(210);
  const result = dailyTrend([...bars.reverse(), bars[0], { t: NaN, c: 1 }])!;
  assert.equal(result.sma50, 185.5);
  assert.equal(result.sma200, 110.5);
  assert.equal(result.rsi14, 100);
});
test("RSI handles losses, flat sessions, insufficient data and Wilder smoothing", () => {
  assert.equal(dailyTrend(series(14)), null);
  assert.equal(dailyTrend(series(15).map(b => ({ ...b, c: 16 - b.c })))?.rsi14, 0);
  assert.equal(dailyTrend(series(15).map(b => ({ ...b, c: 4 })))?.rsi14, null);
  const trend = dailyTrend([...series(15), { t: 15 * 86400000, c: 2 }])!;
  assert.equal(trend.rsi14, 50);
  assert.equal(trend.sma50, null);
  assert.equal(trend.sma200, null);
});
test("earnings yield needs a finite positive multiple", () => {
  assert.equal(earningsYield(24), 4.17);
  for (const pe of [0, -4, NaN, Infinity, null]) assert.equal(earningsYield(pe), null);
});


test("invalid escapes are rejected and simultaneous chart reads share one request, then retry on failure", async () => {
  assert.equal(resolveAsset("stock", "BAD%"), null);
  let calls = 0;
  const load = createHistoryLoader({
    now: () => 0,
    getYahooSeries: async () => { calls++; return null; },
    getUpstoxDaily: async () => null,
  });
  const asset = resolveAsset("stock", "AAPL")!;
  await Promise.all([load(asset, "1y"), load(asset, "1y")]);
  assert.equal(calls, 1);
  await load(asset, "1y");
  assert.equal(calls, 2);
});
