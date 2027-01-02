import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCompany, type DemoCompany, type MetricKey } from "../engine";
import { DEMO_COMPANIES, SNAPSHOT } from "../fixtures";
import { discoveryDemoAvailable } from "../access";

const sample = () => structuredClone(DEMO_COMPANIES[0]);
const evaluate = (company = sample(), date = SNAPSHOT) => evaluateCompany(company, date, "baseline");
const value = (key: MetricKey, company = sample(), date = SNAPSHOT) => evaluate(company, date).metrics.find(metric => metric.key === key)!.value;

test("six fictional cases cover distinct outcomes and presets", () => {
  assert.deepEqual(DEMO_COMPANIES.map(c => evaluate(c).status), ["meets", "misses", "misses", "incomplete", "out-of-scope", "misses"]);
  assert.equal(evaluateCompany(DEMO_COMPANIES[5], SNAPSHOT, "cash").status, "meets");
  assert.equal(new Set(DEMO_COMPANIES.map(c => c.id)).size, 6);
});
test("calculations preserve exact units and growth window", () => {
  assert.equal(value("revenueGrowth"), 21.64);
  assert.equal(value("profitGrowth"), 35.72);
  assert.equal(value("operatingMargin"), 21.11);
  assert.equal(value("fcfMargin"), 13.89);
  assert.equal(value("cashConversion"), 132);
  assert.equal(value("debtRevenue"), 2.78);
  assert.equal(value("earningsMultiple"), 20);
  assert.equal(evaluate().growthFrom, "2023-03-31");
});
test("threshold direction, equality, and negative cash flow", () => {
  const c = sample();
  c.marketCap!.amount = 750;
  assert.equal(evaluate(c).metrics.find(m => m.key === "earningsMultiple")?.status, "meets");
  c.marketCap!.amount = 751;
  assert.equal(evaluate(c).metrics.find(m => m.key === "earningsMultiple")?.status, "misses");
  assert.equal(value("fcfMargin", DEMO_COMPANIES[2]), -3.53);
  assert.equal(value("debtRevenue", DEMO_COMPANIES[5]), -7.41);
});
test("missing values remain unknown; true zero is distinct", () => {
  const c = sample();
  c.filings[3].values.freeCashFlow = null;
  assert.equal(value("fcfMargin", c), null);
  assert.equal(evaluate(c).status, "incomplete");
  c.filings[3].values.freeCashFlow = 0;
  assert.equal(value("fcfMargin", c), 0);
  assert.equal(evaluate(c).status, "misses");
});
test("unprofitable companies have unknown growth and earnings multiple", () => {
  const c = sample();
  c.filings[3].values.netIncome = -1;
  assert.equal(value("profitGrowth", c), null);
  assert.equal(value("cashConversion", c), null);
  assert.equal(value("earningsMultiple", c), null);
  assert.equal(value("revenueGrowth", c), 21.64);
});
test("no look-ahead: future filing or revision cannot affect results", () => {
  const c = sample();
  const before = evaluate(c);
  c.filings.push({ fiscalEnd: "2026-03-31", availableOn: "2027-01-02", values: { revenue: 9999 } });
  assert.deepEqual(evaluate(c), before);
  c.filings[3].availableOn = "2027-01-02";
  assert.equal(evaluate(c).fiscalEnd, "2025-03-31");
  assert.equal(value("revenueGrowth", c), null);
});
test("ambiguous visible revisions fail closed", () => {
  const c = sample();
  c.filings.push(structuredClone(c.filings[3]));
  assert.equal(evaluate(c).status, "incomplete");
  assert.ok(evaluate(c).metrics.every(m => m.value === null));
});
test("invalid dates, currency and stale reports fail closed", () => {
  const c = sample();
  c.filings[3].fiscalEnd = "2026-02-31";
  assert.equal(evaluate(c).fiscalEnd, null);
  assert.equal(evaluate(sample(), "2028-01-01").status, "incomplete");
  assert.equal(evaluate(sample(), "2026-02-31").status, "incomplete");
  assert.equal(evaluate({...sample(), reportingCurrency: ""}).status, "incomplete");
});
test("missing annual period prevents misleading three-year CAGR", () => {
  const c = sample();
  c.filings.splice(1, 1);
  assert.equal(value("revenueGrowth", c), null);
  assert.equal(value("profitGrowth", c), null);
});
test("invalid, stale, unavailable or mismatched cap is never used", () => {
  for (const change of [
    { amount: 0 }, { amount: Infinity }, { currency: "USD" },
    { availableOn: "2027-01-01" }, { observedOn: "2026-11-01" },
    { observedOn: "2026-06-01" }, { observedOn: "2026-12-31", availableOn: "2026-12-30" },
  ]) {
    const c = sample();
    c.marketCap = { ...c.marketCap!, ...change };
    assert.equal(value("earningsMultiple", c), null, JSON.stringify(change));
  }
});
test("financial industry and non-synthetic sources cannot be screened", () => {
  assert.equal(evaluate(DEMO_COMPANIES[4]).status, "out-of-scope");
  const c = {...sample(), dataKind: "external"} as unknown as DemoCompany;
  assert.equal(evaluate(c).status, "incomplete");
  assert.ok(evaluate(c).metrics.every(m => m.value === null));
});
test("preview or local dev only, production hard-denied", () => {
  assert.equal(discoveryDemoAvailable({}), false);
  assert.equal(discoveryDemoAvailable({ NODE_ENV: "production" }), false);
  assert.equal(discoveryDemoAvailable({ NODE_ENV: "development" }), true);
  assert.equal(discoveryDemoAvailable({ VERCEL_ENV: "preview", NODE_ENV: "production" }), true);
  assert.equal(discoveryDemoAvailable({ VERCEL_ENV: "production", NODE_ENV: "development" }), false);
  assert.equal(discoveryDemoAvailable({ VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "production" }), false);
});
