import { test } from "node:test";
import assert from "node:assert/strict";
import { fiscalYearPe, marketCapFromShares } from "../valuation";
import { buildFiscalYearPe, buildKeyStats, peBasis } from "../keyStats";
import { deriveFundamentals } from "../../analytics/screener";

test("valuation math rejects speculative, invalid and non-positive inputs", () => {
  for (const invalid of [null, undefined, 0, -5, NaN, Infinity]) {
    assert.equal(marketCapFromShares(invalid, 10), null);
    assert.equal(marketCapFromShares(10, invalid), null);
    assert.equal(fiscalYearPe(100, invalid), null);
    assert.equal(fiscalYearPe(invalid, 10), null);
  }
  assert.equal(marketCapFromShares(Number.MAX_VALUE, 2), null);
  assert.equal(fiscalYearPe(Number.MAX_VALUE, Number.MIN_VALUE), null);
});

test("stock page and screener produce the same FY P/E with the same inputs, without replacing provider P/E", () => {
  const yahoo = { sharesOutstanding: { value: 5e7, asOf: "2026-09-30" }, epsTtm: { value: 5, asOf: "2026-09-30" }, netIncomeFy: { value: 2e8, asOf: "2026-03-31", currency: "INR" }, currency: "INR" };
  const stats = buildKeyStats({ price: 100, provider: { pe: 20 }, providerName: "Upstox", yahoo, dividends: null, currency: "INR" });
  const fy = buildFiscalYearPe(stats.marketCap, yahoo, "INR");
  const screen = deriveFundamentals(100, { sector: null, sharesOutstanding: 5e7, netIncomeFy: 2e8 });
  assert.equal(stats.pe?.value, 20);
  assert.equal(peBasis(stats.pe), "Provider-reported");
  assert.equal(fy?.value, 25);
  assert.match(fy!.source, /FY ending 2026-03-31/);
  assert.equal(screen.pe, fy?.value);
  assert.equal(screen.marketCap, stats.marketCap?.value);
  assert.equal(buildFiscalYearPe(stats.marketCap, yahoo, "USD"), null);
  assert.equal(buildFiscalYearPe(stats.marketCap, yahoo, null), null);
  assert.equal(buildFiscalYearPe(stats.marketCap, { ...yahoo, netIncomeFy: { ...yahoo.netIncomeFy, value: -1 } }, "INR"), null);
  assert.equal(peBasis({ value: 20, source: "Price ÷ EPS (TTM)" }), "TTM");
});
