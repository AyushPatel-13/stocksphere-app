import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateFinancialQuality, financialQualityPreviewEnabled } from "../financialQuality";
import { summariseStatements } from "../statementSummary";
import type { Statements, StatementPeriod } from "../../../apis/yahooStatements";
const NOW = Date.parse("2026-12-31T00:00:00Z");
const row = (asOf: string, values: StatementPeriod["values"]): StatementPeriod => ({ asOf, values });
const sample: Statements = { currency: "INR", quarterly: [row("2026-09-30", { revenue: 999999 })], annual: [
  row("2026-03-31", { revenue: 160, netIncome: 20, operatingIncome: 40, operatingCashFlow: 30, freeCashFlow: 16, totalDebt: 40, cash: 50 }),
  row("2024-03-31", { revenue: 110, netIncome: 11 }),
  row("2025-03-31", { revenue: 130, netIncome: 15 }),
  row("2023-03-31", { revenue: 80, netIncome: 10 }),
] };
test("cash conversion, historical margins and three-year CAGR computed without quarterly mixing", () => {
  const q = calculateFinancialQuality(sample, NOW)!;
  assert.equal(q.fiscalEnd, "2026-03-31");
  assert.equal(q.growthYears, 3);
  assert.equal(q.revenueCagrPct, 25.99);
  assert.equal(q.netIncomeCagrPct, 25.99);
  assert.equal(q.operatingMarginPct, 25);
  assert.equal(q.freeCashFlowMarginPct, 10);
  assert.equal(q.operatingCashToNetIncomePct, 150);
  assert.equal(q.reportedDebtLessCash, -10);
  assert.equal(q.staleAnnual, false);
});
test("two consecutive years of growth allowed with three annual periods, gaps break the window", () => {
  const q = calculateFinancialQuality({ ...sample, annual: sample.annual.slice(0, 3) }, NOW)!;
  assert.equal(q.growthYears, 2);
  const gap = calculateFinancialQuality({ ...sample, annual: [sample.annual[0], sample.annual[1], sample.annual[3]] }, NOW)!;
  assert.equal(gap.revenueCagrPct, null);
  assert.equal(gap.growthFrom, null);
});
test("losses, zero denominators and missing reported debt do not become numeric guesses", () => {
  const q = calculateFinancialQuality({ ...sample, annual: [
    row("2024-03-31", { revenue: 100, netIncome: 10 }),
    row("2025-03-31", { revenue: 0, netIncome: -10 }),
    row("2026-03-31", { revenue: 150, netIncome: 0, operatingCashFlow: -10, freeCashFlow: -15, totalDebt: 0 }),
  ] }, NOW)!;
  assert.equal(q.revenueCagrPct, null);
  assert.equal(q.netIncomeCagrPct, null);
  assert.equal(q.operatingCashToNetIncomePct, null);
  assert.equal(q.reportedDebtLessCash, null);
  assert.equal(q.freeCashFlowMarginPct, -10);
});
test("ambiguous dates, currencies, future periods and quarter-only statements rejected", () => {
  for (const input of [
    { ...sample, currency: null },
    { ...sample, annual: [...sample.annual, sample.annual[0]] },
    { ...sample, annual: [...sample.annual, row("2026-02-30", { revenue: 1 })] },
    { ...sample, annual: [...sample.annual, row("2027-03-31", { revenue: 1 })] },
    { ...sample, annual: [] },
  ]) assert.equal(calculateFinancialQuality(input, NOW), null);
});
test("stale data explicitly marked, zero is preserved and nonfinite arithmetic omitted", () => {
  const q = calculateFinancialQuality({ ...sample, annual: [row("2024-03-31", {
    revenue: Number.MIN_VALUE, operatingIncome: Number.MAX_VALUE, totalDebt: 0, cash: 0,
  })] }, NOW)!;
  assert.equal(q.staleAnnual, true);
  assert.equal(q.reportedDebtLessCash, 0);
  assert.equal(q.operatingMarginPct, null);
});
test("default summary unchanged; only explicit preview configuration can enable quality", () => {
  assert.equal(summariseStatements(sample)?.financialQuality, undefined);
  assert.ok(summariseStatements(sample, NOW)?.financialQuality);
  for (const env of [{}, { AI_FINANCIAL_QUALITY_PREVIEW: "true" }, { VERCEL_ENV: "production", AI_FINANCIAL_QUALITY_PREVIEW: "true" }, { VERCEL_ENV: "preview" }])
    assert.equal(financialQualityPreviewEnabled(env), false);
  assert.equal(financialQualityPreviewEnabled({ VERCEL_ENV: "preview", AI_FINANCIAL_QUALITY_PREVIEW: "true" }), true);
});
