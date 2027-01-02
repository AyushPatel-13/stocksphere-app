import { test } from "node:test";
import assert from "node:assert/strict";
import { auditNumericClaims } from "../numericAudit";
import type { Evidence } from "../citations";

const e = (id: string, data: unknown): Evidence => ({
  id, title: "Synthetic record", source: "Fixture", fetchedAt: "2026-12-31", data,
});
const evidence = [
  e("E1", { price: 2530, currency: "INR", changePercent: -0.92, previousClose: 2553.5, volume: 1000 }),
  e("E2", { price: 17.64, currency: "USD", summary: "P/E 17.64; P/E 99" }),
  e("E3", { pe: 17.64, pb: 2.5, roe: 12.5, dividendYield: 0, currency: "INR" }),
  e("E4", [{ symbol: "TCS.NS", returnPct: -17.68, maxDrawdownPct: -23.5, currency: "INR" }]),
  e("E5", { reportingCurrency: "INR", annual: { fiscalEnd: "2026-03-31", revenue: 100, netIncome: 20, totalDebt: 0, yearOverYear: { revenueGrowthPct: 10 } }, quarterly: { fiscalEnd: "2026-09-30", revenue: 30, netIncome: 5 } }),
  e("E6", { reportingCurrency: "INR", financialQuality: { revenueCagrPct: 12.5, fiscalEnd: "2026-03-31", reportingCurrency: "INR" } }),
];
const audit = (text: string, data = evidence) => auditNumericClaims(text, data);
test("correct cited claims, grouped refs, Markdown tables and reasonable decimals pass", () => {
  const result = audit("TCS trades at ₹2,530 [E1] with P/E 17.64 [E3].\n| P/B | 2.5x | [E3] |\nROE 12.5% [E3, E4].\nPrice return -17.7% [E4].");
  assert.equal(result.checked, 5);
  assert.deepEqual(result.issues, []);
});
test("citation to a number in another metric or unstructured text cannot support P/E", () => {
  assert.deepEqual(audit("P/E 17.64 [E2].").issues, [{ metric: "pe", reason: "missing_metric" }]);
  assert.deepEqual(audit("P/E 2.5 [E3].").issues, [{ metric: "pe", reason: "value_mismatch" }]);
});
test("citation must accompany the claim, not an unrelated following claim or sentence", () => {
  assert.equal(audit("Price 2530 with P/E 17.64 [E3].").issues[0]?.reason, "missing_citation");
  assert.equal(audit("P/E 17.64. Unrelated [E3].").issues[0]?.reason, "missing_citation");
  assert.equal(audit("P/E 17.64 [E99].").issues[0]?.reason, "unknown_citation");
  assert.equal(audit("P/E 17.64 [E3, E99].").issues[0]?.reason, "unknown_citation");
});
test("currency mismatch, scaled amounts, percent-vs-multiple and basis point mismatch", () => {
  for (const claim of ["Price $2530 [E1]", "Price 2530 USD [E1]", "Price ₹2530 Cr [E1]", "P/E 17.64% [E3]", "ROE 12.5x [E3]", "ROE 12.5 bps [E3]"]) {
    assert.equal(audit(claim).issues[0]?.reason, "unit_mismatch", claim);
  }
});
test("sign and zero are significant; no rounding to zero or invented integer rounding", () => {
  assert.equal(audit("Price return 17.68% [E4]").issues[0]?.reason, "value_mismatch");
  assert.equal(audit("Session change −0.92% [E1]").issues.length, 0);
  assert.equal(audit("Session change 0% [E1]").issues[0]?.reason, "value_mismatch");
  assert.equal(audit("Dividend yield 0% [E3]").issues.length, 0);
  assert.equal(audit("P/E 18 [E3]").issues[0]?.reason, "value_mismatch");
});
test("fiscal values must bind to the intended fiscal period, with explicit qualifier or date", () => {
  assert.deepEqual(audit("Annual revenue INR 100 [E5].\nQuarterly revenue INR 30 [E5].\n| Net income | INR 20 | 2026-03-31 | [E5] |").issues, []);
  assert.equal(audit("Revenue INR 100 [E5]").issues[0]?.reason, "ambiguous_metric");
  assert.equal(audit("Annual revenue INR 30 [E5]").issues[0]?.reason, "value_mismatch");
  assert.equal(audit("Annual revenue INR 100 2026-09-30 [E5]").issues[0]?.reason, "missing_metric");
  assert.equal(audit("Annual revenue growth 10% [E5]").issues.length, 0);
});
test("quality claims require the computed structured record; missing metrics not zero", () => {
  assert.deepEqual(audit("Revenue CAGR 12.5% [E6]").issues, []);
  assert.equal(audit("Operating margin 0% [E6]").issues[0]?.reason, "missing_metric");
  assert.equal(audit("Revenue CAGR 12.5% [E3]").issues[0]?.reason, "missing_metric");
});
test("ranges, duplicate candidate evidence and forged sources headings do not silently pass", () => {
  assert.equal(audit("P/E 17.64–25 [E3]").issues[0]?.reason, "unsupported_format");
  assert.equal(audit("P/E 17.64 [E3, E7]", [...evidence, e("E7", { pe: 17.64 })]).issues[0]?.reason, "ambiguous_metric");
  assert.equal(audit("## Sources\nP/E 99 [E3]").issues[0]?.reason, "value_mismatch");
});
test("does not claim unsupported free-form prose has been verified", () => {
  assert.deepEqual(audit("Management could improve efficiency [E2]. Fiscal 2026."), { checked: 0, issues: [] });
});
