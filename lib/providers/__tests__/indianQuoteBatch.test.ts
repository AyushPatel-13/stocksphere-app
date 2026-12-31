import test from "node:test";
import assert from "node:assert/strict";
import { loadIndianQuoteBatch } from "../indianQuoteBatch";

const tcs = "NSE_EQ|INE467B01029";
const reliance = "NSE_EQ|INE002A01018";
function envelope(key: string, price: number, symbol?: string) {
  return { instrument_token: key, last_price: price, symbol, prev_close_price: price - 1 };
}
test("batch uses known instrument identities, not optional provider display symbols", async () => {
  const quotes = await loadIndianQuoteBatch(["TCS.NS", "RELIANCE", "tcs"], async symbol => ({ instrument_key: symbol === "TCS" ? tcs : reliance }), async keys => {
    assert.deepEqual(keys, [tcs, reliance]);
    return { data: { a: envelope(tcs, 200, "NSE:TCS"), b: envelope(reliance, 300) } };
  });
  assert.deepEqual(quotes.map(q => [q.symbol, q.source, q.price]), [["TCS", "Upstox", 200], ["RELIANCE", "Upstox", 300]]);
});
test("NSE master resolves verified EQ listings locally, searches missing/non-EQ rows only", async () => {
  const asked: string[] = [];
  const quotes = await loadIndianQuoteBatch(["TCS", "RELIANCE"], async symbol => { asked.push(symbol); return { instrument_key: reliance }; },
    async keys => { assert.deepEqual(keys, [tcs, reliance]); return { data: { a: envelope(tcs, 200), b: envelope(reliance, 300) } }; },
    async () => [{ symbol: "TCS", isin: "INE467B01029", series: "EQ", name: "TCS", listedOn: null }, { symbol: "RELIANCE", isin: "INE002A01018", series: "BE", name: "Reliance", listedOn: null }]);
  assert.equal(quotes.length, 2);
  assert.deepEqual(asked, ["RELIANCE"]);
});
test("a failed master or instrument lookup cannot sink successfully priced symbols", async () => {
  const quotes = await loadIndianQuoteBatch(["TCS", "RELIANCE"], async symbol => {
    if (symbol === "RELIANCE") throw new Error("search down");
    return { instrument_key: tcs };
  }, async () => ({ data: { a: envelope(tcs, 200) } }), async () => { throw new Error("master down"); });
  assert.deepEqual(quotes.map(q => q.symbol), ["TCS"]);
  assert.deepEqual(await loadIndianQuoteBatch(["TCS"], async () => ({ instrument_key: tcs }), async () => ({ data: { a: envelope(tcs, 0) } })), []);
});
