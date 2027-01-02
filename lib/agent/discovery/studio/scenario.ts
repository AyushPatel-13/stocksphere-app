import { evaluateCompany, type DemoCompany } from "../engine";
import { SNAPSHOT } from "../fixtures";
export type ScenarioAssumptions = { revenueChangePct: number; operatingMarginChangePp: number; fcfMarginChangePp: number; interestRateChangePp: number };
export const SCENARIOS = {
  downside: { revenueChangePct: -20, operatingMarginChangePp: -5, fcfMarginChangePp: -5, interestRateChangePp: 2 },
  flat: { revenueChangePct: 0, operatingMarginChangePp: 0, fcfMarginChangePp: 0, interestRateChangePp: 0 },
  expansion: { revenueChangePct: 15, operatingMarginChangePp: 2, fcfMarginChangePp: 2, interestRateChangePp: 0 },
} satisfies Record<string, ScenarioAssumptions>;
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
export function stressCompany(company: DemoCompany, assumptions: ScenarioAssumptions, snapshot = SNAPSHOT) {
  const valid = (n: number, lo: number, hi: number) => finite(n) && n >= lo && n <= hi;
  if (!valid(assumptions.revenueChangePct, -100, 100) || !valid(assumptions.operatingMarginChangePp, -100, 100) ||
      !valid(assumptions.fcfMarginChangePp, -100, 100) || !valid(assumptions.interestRateChangePp, -20, 20)) return null;
  const result = evaluateCompany(company, snapshot, "baseline");
  if (company.dataKind !== "synthetic" || result.status === "out-of-scope" || !result.fiscalEnd || result.metrics.every(m => m.value === null)) return null;
  const filing = company.filings.find(f => f.fiscalEnd === result.fiscalEnd && f.availableOn === result.filingAvailableOn);
  if (!filing) return null;
  const { revenue, operatingIncome, freeCashFlow, totalDebt } = filing.values;
  if (!finite(revenue) || revenue <= 0) return null;
  const stressedRevenue = revenue * (1 + assumptions.revenueChangePct / 100);
  const stress = (value: number | null, shift: number) => finite(value) ? stressedRevenue * (value / revenue + shift / 100) : null;
  const out = [
    { label: "Revenue", baseline: revenue, stressed: stressedRevenue },
    { label: "Operating income", baseline: finite(operatingIncome) ? operatingIncome : null, stressed: stress(operatingIncome, assumptions.operatingMarginChangePp) },
    { label: "Free cash flow", baseline: finite(freeCashFlow) ? freeCashFlow : null, stressed: stress(freeCashFlow, assumptions.fcfMarginChangePp) },
    { label: "Incremental annual interest expense", baseline: null, stressed: finite(totalDebt) && totalDebt >= 0 ? totalDebt * assumptions.interestRateChangePp / 100 : null },
  ];
  return { companyId: company.id, fiscalEnd: filing.fiscalEnd, availableOn: filing.availableOn, snapshot, currency: company.reportingCurrency, assumptions,
    rows: out.map(row => ({ ...row, stressed: finite(row.stressed) ? row.stressed : null })),
    limitations: "Single-period illustrative sensitivity; no probabilities, compounding, target prices, taxes, refinancing, or interest adjustment to reported free cash flow. Interest sensitivity assumes all reported debt reprices." };
}
