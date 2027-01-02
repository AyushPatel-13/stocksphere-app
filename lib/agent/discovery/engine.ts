import { calculateFinancialQuality } from "../tools/financialQuality";

const DAY = 86_400_000;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const round = (v: number): number | null => finite(Math.round(v * 100) / 100) ? Math.round(v * 100) / 100 : null;

export type Filing = {
  fiscalEnd: string;
  availableOn: string;
  values: Record<string, number | null>;
};
export type DemoCompany = {
  id: string;
  name: string;
  sector: string;
  businessType: "non-financial" | "financial";
  dataKind: "synthetic";
  reportingCurrency: string;
  filings: Filing[];
  marketCap: { amount: number; currency: string; observedOn: string; availableOn: string } | null;
};

export const METRICS = [
  { key: "revenueGrowth", label: "Revenue CAGR", unit: "%", direction: "min", definition: "3-year compound annual growth in reported revenue." },
  { key: "profitGrowth", label: "Net income CAGR", unit: "%", direction: "min", definition: "3-year compound annual growth in positive net income." },
  { key: "operatingMargin", label: "Operating margin", unit: "%", direction: "min", definition: "Annual operating income divided by revenue." },
  { key: "fcfMargin", label: "Free cash flow margin", unit: "%", direction: "min", definition: "Annual reported free cash flow divided by revenue." },
  { key: "cashConversion", label: "Cash conversion", unit: "%", direction: "min", definition: "Annual operating cash flow divided by positive net income." },
  { key: "debtRevenue", label: "Debt less cash / revenue", unit: "%", direction: "max", definition: "Reported debt less cash equivalents divided by annual revenue; a limited proxy, not a full leverage measure." },
  { key: "earningsMultiple", label: "Annual earnings multiple", unit: "×", direction: "max", definition: "Synthetic market capitalization divided by positive latest annual net income; not a forward or TTM P/E." },
] as const;
export type MetricKey = typeof METRICS[number]["key"];
export type Thresholds = Record<MetricKey, number>;

export const PRESETS = {
  baseline: { label: "Baseline exercise", thresholds: { revenueGrowth: 12, profitGrowth: 12, operatingMargin: 12, fcfMargin: 5, cashConversion: 80, debtRevenue: 30, earningsMultiple: 30 } },
  growth: { label: "Higher growth", thresholds: { revenueGrowth: 20, profitGrowth: 20, operatingMargin: 12, fcfMargin: 5, cashConversion: 80, debtRevenue: 30, earningsMultiple: 30 } },
  cash: { label: "Cash-focused", thresholds: { revenueGrowth: 8, profitGrowth: 8, operatingMargin: 12, fcfMargin: 12, cashConversion: 110, debtRevenue: 10, earningsMultiple: 25 } },
} satisfies Record<string, { label: string; thresholds: Thresholds }>;
export type Preset = keyof typeof PRESETS;
export type MetricResult = { key: MetricKey; value: number | null; threshold: number; status: "meets" | "misses" | "unknown" };
export type DiscoveryResult = {
  id: string; name: string; sector: string;
  status: "meets" | "misses" | "incomplete" | "out-of-scope";
  metrics: MetricResult[];
  fiscalEnd: string | null; growthFrom: string | null; filingAvailableOn: string | null;
  valuationObservedOn: string | null; notes: string[];
};

function report(company: DemoCompany, thresholds: Thresholds, values: Partial<Record<MetricKey, number | null>>, notes: string[], dates: Partial<Pick<DiscoveryResult, "fiscalEnd" | "growthFrom" | "filingAvailableOn" | "valuationObservedOn">> = {}, excluded = false): DiscoveryResult {
  const metrics = METRICS.map(({ key, direction }) => {
    const value = values[key] ?? null;
    const threshold = thresholds[key];
    const status: MetricResult["status"] = !finite(value) || !finite(threshold) ? "unknown" :
      (direction === "min" ? value >= threshold : value <= threshold) ? "meets" : "misses";
    return { key, value: finite(value) ? value : null, threshold, status };
  });
  const status = excluded ? "out-of-scope" : metrics.some(m => m.status === "unknown") ? "incomplete" :
    metrics.some(m => m.status === "misses") ? "misses" : "meets";
  return {
    id: company.id, name: company.name, sector: company.sector, status, metrics,
    fiscalEnd: dates.fiscalEnd ?? null, growthFrom: dates.growthFrom ?? null,
    filingAvailableOn: dates.filingAvailableOn ?? null, valuationObservedOn: dates.valuationObservedOn ?? null,
    notes,
  };
}

function valuation(company: DemoCompany, latest: Filing, asOf: string) {
  const quote = company.marketCap;
  const profit = latest.values.netIncome;
  if (!quote || !finite(quote.amount) || quote.amount <= 0 || !finite(profit) || profit <= 0 ||
      quote.currency !== company.reportingCurrency || !validDay(quote.observedOn) || !validDay(quote.availableOn) ||
      quote.observedOn > quote.availableOn || quote.availableOn > asOf || quote.observedOn < latest.availableOn ||
      Date.parse(asOf) - Date.parse(quote.observedOn) > 30 * DAY) return null;
  return round(quote.amount / profit);
}

/** Synthetic-only, end-of-day point-in-time exercise. No provider or LLM calls,
 * no recommendation or predicted return. Compare each known rounded diagnostic
 * to its transparent example threshold, never a weighted or probability score.
 */
export function evaluateCompany(company: DemoCompany, asOf: string, preset: Preset): DiscoveryResult {
  const thresholds = PRESETS[preset].thresholds;
  const incomplete = (note: string) => report(company, thresholds, {}, [note]);
  if (company.dataKind !== "synthetic") return incomplete("Source is not a synthetic fixture; no data was evaluated.");
  if (!validDay(asOf) || !/^[A-Z]{3}$/.test(company.reportingCurrency)) return incomplete("Invalid cutoff or reporting currency.");
  if (company.businessType !== "non-financial") {
    return report(company, thresholds, {}, ["Banks and other financial businesses need a separate methodology. This exercise does not apply these metrics to them."], {}, true);
  }

  // Never use a filing unavailable at the selected cutoff, even if its fiscal
  // period ended earlier. Duplicate visible periods are ambiguous revisions;
  // refuse rather than choose a restatement without a vintage contract.
  if (company.filings.some(f => !validDay(f.fiscalEnd) || !validDay(f.availableOn) || f.fiscalEnd > f.availableOn)) {
    return incomplete("Filing period or availability date is invalid.");
  }
  const visible = company.filings.filter(f => f.availableOn <= asOf).slice().sort((a, b) => a.fiscalEnd.localeCompare(b.fiscalEnd));
  if (new Set(visible.map(f => f.fiscalEnd)).size !== visible.length) return incomplete("Multiple visible filings for one fiscal period; revision provenance required.");
  const latest = visible.at(-1);
  if (!latest) return incomplete("No annual filing was available by the snapshot date.");
  const dates = { fiscalEnd: latest.fiscalEnd, filingAvailableOn: latest.availableOn };
  const quality = calculateFinancialQuality({
    currency: company.reportingCurrency,
    annual: visible.map(f => ({ asOf: f.fiscalEnd, values: f.values })),
    quarterly: [],
  }, Date.parse(asOf));
  if (!quality || quality.staleAnnual) {
    return report(company, thresholds, {}, ["Annual data is unavailable or older than 550 days at the snapshot date."], dates);
  }

  const notes: string[] = [];
  const fullGrowthWindow = quality.growthYears === 3;
  if (!fullGrowthWindow) notes.push("A comparable growth window needs four consecutive annual filings and positive values for each growth metric.");
  if (quality.revenueCagrPct === null || quality.netIncomeCagrPct === null) notes.push("A missing, zero or negative growth input cannot be treated as a growth rate.");
  const revenue = latest.values.revenue;
  const debtRatio = quality.reportedDebtLessCash !== null && finite(revenue) && revenue > 0 ? round(quality.reportedDebtLessCash / revenue * 100) : null;
  const multiple = valuation(company, latest, asOf);
  if (multiple === null) notes.push("Valuation requires a positive annual profit and a same-currency market-cap observation available at the cutoff, no more than 30 days old and no earlier than that filing.");
  if (finite(latest.values.netIncome) && latest.values.netIncome <= 0) notes.push("Latest annual net income is non-positive.");
  if (finite(latest.values.freeCashFlow) && latest.values.freeCashFlow < 0) notes.push("Latest annual free cash flow is negative.");
  if (!notes.length) notes.push("All required periods and valuation inputs were available in this synthetic snapshot.");
  return report(company, thresholds, {
    revenueGrowth: fullGrowthWindow ? quality.revenueCagrPct : null,
    profitGrowth: fullGrowthWindow ? quality.netIncomeCagrPct : null,
    operatingMargin: quality.operatingMarginPct, fcfMargin: quality.freeCashFlowMarginPct,
    cashConversion: quality.operatingCashToNetIncomePct, debtRevenue: debtRatio, earningsMultiple: multiple,
  }, notes, { ...dates, growthFrom: fullGrowthWindow ? quality.growthFrom : null,
    valuationObservedOn: multiple !== null ? company.marketCap!.observedOn : null });
}
