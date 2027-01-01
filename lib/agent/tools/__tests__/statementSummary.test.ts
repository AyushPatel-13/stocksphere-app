import { test } from "node:test";
import assert from "node:assert/strict";
import { summariseStatements } from "../statementSummary";
import type { Statements, StatementPeriod } from "../../../apis/yahooStatements";

const row = (asOf: string, values: StatementPeriod["values"]): StatementPeriod => ({ asOf, values });
const data = (annual: StatementPeriod[], quarterly: StatementPeriod[] = [], currency: string | null = "INR"): Statements => ({ currency, annual, quarterly });

test("annual and quarterly figures retain reporting units and same-period comparisons", () => {
  const summary = summariseStatements(data([
    row("2026-03-31", { revenue: 120, netIncome: 12, cash: 0, totalDebt: 50 }),
    row("2025-03-31", { revenue: 100, netIncome: 10 }),
  ], [
    row("2025-09-30", { revenue: 20, netIncome: 4 }),
    row("2026-06-30", { revenue: 50, netIncome: 5 }),
    row("2026-09-30", { revenue: 30, netIncome: 3 }),
  ]))!;
  assert.equal(summary.reportingCurrency, "INR");
  assert.equal(summary.annual?.cash, 0);
  assert.equal(summary.annual?.totalDebt, 50);
  assert.equal(summary.annual?.netMarginPct, 10);
  assert.equal(summary.annual?.yearOverYear?.revenueGrowthPct, 20);
  assert.equal(summary.quarterly?.yearOverYear?.revenueGrowthPct, 50);
  assert.equal(summary.quarterly?.yearOverYear?.netIncomeGrowthPct, -25);
});

test("unknown or mixed currency and absent records are unavailable", () => {
  assert.equal(summariseStatements(data([row("2026-03-31", { revenue: 10 })], [], null)), null);
  assert.equal(summariseStatements(data([row("2026-03-31", { revenue: null, netIncome: Infinity })])), null);
  assert.equal(summariseStatements(null), null);
});

test("does not invent growth across missing years or from a loss/zero; retains negative figures", () => {
  const a = summariseStatements(data([row("2024-03-31", { revenue: 10 }), row("2026-03-31", { revenue: 20, netIncome: -5 })]))!;
  assert.equal(a.annual?.yearOverYear, null);
  assert.equal(a.annual?.netMarginPct, -25);
  const b = summariseStatements(data([row("2025-03-31", { revenue: 0, netIncome: -2 }), row("2026-03-31", { revenue: 20, netIncome: 5 })]))!;
  assert.equal(b.annual?.yearOverYear, null);
  assert.equal(b.annual?.freeCashFlow, undefined);
});

test("invalid dates and non-finite figures do not enter evidence; quarterly-only coverage is valid", () => {
  const a = summariseStatements(data([row("2026-02-30", { revenue: 10 })], [row("2026-09-30", { revenue: 0, netIncome: 0, freeCashFlow: -2, totalDebt: NaN })], "USD"))!;
  assert.equal(a.annual, null);
  assert.equal(a.quarterly?.freeCashFlow, -2);
  assert.equal(a.quarterly?.totalDebt, undefined);
  assert.equal(a.quarterly?.netMarginPct, null);
});
