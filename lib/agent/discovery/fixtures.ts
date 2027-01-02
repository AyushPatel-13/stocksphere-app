import type { DemoCompany, Filing } from "./engine";

/** Hand-written fictional cases; not exchange symbols, derived data, or
 * predictions. All amounts are arbitrary, consistent unscaled INR units. */
export const SNAPSHOT = "2026-12-31";
const years = ["2023", "2024", "2025", "2026"];
function filings(revenue: number[], profit: number[], latest: Partial<Filing["values"]>): Filing[] {
  return years.map((year, i) => ({
    fiscalEnd: `${year}-03-31`, availableOn: `${year}-06-30`,
    values: { revenue: revenue[i], netIncome: profit[i], ...(i === 3 ? latest : {}) },
  }));
}
const cap = (amount: number): DemoCompany["marketCap"] => ({ amount, currency: "INR", observedOn: "2026-12-30", availableOn: "2026-12-30" });

export const DEMO_COMPANIES: DemoCompany[] = [
  { id: "demo-a", name: "Example A — Steady expansion", sector: "Industrial", businessType: "non-financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: filings([100, 120, 145, 180], [10, 13, 18, 25], { operatingIncome: 38, freeCashFlow: 25, operatingCashFlow: 33, totalDebt: 20, cash: 15 }), marketCap: cap(500) },
  { id: "demo-b", name: "Example B — Fast but expensive", sector: "Technology", businessType: "non-financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: filings([100, 145, 200, 260], [10, 14, 23, 40], { operatingIncome: 60, freeCashFlow: 15, operatingCashFlow: 43, totalDebt: 50, cash: 10 }), marketCap: cap(2400) },
  { id: "demo-c", name: "Example C — Cash pressure", sector: "Consumer", businessType: "non-financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: filings([100, 120, 140, 170], [12, 14, 17, 21], { operatingIncome: 25, freeCashFlow: -6, operatingCashFlow: 7, totalDebt: 90, cash: 5 }), marketCap: cap(315) },
  { id: "demo-d", name: "Example D — Limited history", sector: "Industrial", businessType: "non-financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: filings([100, 130, 150, 200], [10, 13, 16, 25], { operatingIncome: 40, freeCashFlow: null, operatingCashFlow: 30, totalDebt: null, cash: 0 }).slice(2), marketCap: null },
  { id: "demo-e", name: "Example E — Financial institution", sector: "Financial services", businessType: "financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: [], marketCap: null },
  { id: "demo-f", name: "Example F — Mature cash generator", sector: "Services", businessType: "non-financial", dataKind: "synthetic", reportingCurrency: "INR",
    filings: filings([100, 110, 121, 135], [10, 11, 12, 14], { operatingIncome: 28, freeCashFlow: 25, operatingCashFlow: 19, totalDebt: 5, cash: 15 }), marketCap: cap(280) },
];
