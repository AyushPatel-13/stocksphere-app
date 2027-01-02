import { evaluateCompany, METRICS, type DemoCompany, type DiscoveryResult, type MetricKey, type Preset } from "./engine";
import { DEMO_COMPANIES, SNAPSHOT } from "./fixtures";

export type Lens = "balanced" | "growth" | "earnings" | "valuation";
export const LENSES: Record<Lens, string> = {
  balanced: "Balanced research", growth: "Growth & profitability", earnings: "Earnings quality", valuation: "Valuation & leverage",
};
export type ClaimKind = "strength" | "risk" | "unknown";
export type EvidenceClaim = {
  id: string;
  kind: ClaimKind;
  metric: MetricKey;
  text: string;
  value: number | null;
  threshold: number;
  source: { snapshot: string; fiscalEnd: string | null; filingAvailableOn: string | null; growthFrom: string | null; valuationObservedOn: string | null };
};
export type ResearchReport = {
  companyId: string; companyName: string; snapshot: string; preset: Preset;
  eligible: boolean; status: DiscoveryResult["status"]; claims: EvidenceClaim[];
  known: number; total: number; limitations: string[];
};
const priority: Record<Lens, MetricKey[]> = {
  balanced: METRICS.map(m => m.key),
  growth: ["revenueGrowth","profitGrowth","operatingMargin","fcfMargin","cashConversion","debtRevenue","earningsMultiple"],
  earnings: ["cashConversion","fcfMargin","profitGrowth","operatingMargin","revenueGrowth","debtRevenue","earningsMultiple"],
  valuation: ["earningsMultiple","debtRevenue","cashConversion","fcfMargin","profitGrowth","revenueGrowth","operatingMargin"],
};

/** Claims are generated exclusively from validated point-in-time evidence.
 * No text from a model, company filing or user is ever rendered as a claim. */
export function buildResearchReport(company: DemoCompany, preset: Preset, lens: Lens, snapshot = SNAPSHOT): ResearchReport {
  const result = evaluateCompany(company, snapshot, preset);
  const eligible = company.dataKind === "synthetic" && result.status !== "out-of-scope";
  const claims = eligible ? priority[lens].map(key => {
    const definition = METRICS.find(m => m.key === key)!;
    const m = result.metrics.find(m => m.key === key)!;
    const kind: ClaimKind = m.status === "meets" ? "strength" : m.status === "misses" ? "risk" : "unknown";
    const threshold = `${definition.direction === "min" ? "≥" : "≤"} ${m.threshold}${definition.unit}`;
    const formatted = m.value === null ? "unavailable" : `${m.value.toFixed(2)}${definition.unit}`;
    const text = kind === "unknown" ? `${definition.label}: unavailable. Cannot test the ${threshold} example threshold.` :
      `${definition.label}: ${formatted}; ${kind === "strength" ? "meets" : "misses"} the ${threshold} example threshold.`;
    return { id: `${company.id}:${preset}:${key}:${kind}`, kind, metric: key, text, value: m.value, threshold: m.threshold,
      source: { snapshot, fiscalEnd: result.fiscalEnd, filingAvailableOn: result.filingAvailableOn,
        growthFrom: key === "revenueGrowth" || key === "profitGrowth" ? result.growthFrom : null,
        valuationObservedOn: key === "earningsMultiple" ? result.valuationObservedOn : null } };
  }) : [];
  return { companyId: company.id, companyName: company.name, snapshot, preset, eligible, status: result.status,
    claims, known: claims.filter(c => c.kind !== "unknown").length, total: METRICS.length,
    limitations: [...result.notes, "Synthetic historical diagnostics; no return forecast or investment recommendation.",
      "Thresholds are illustrative; governance, audit qualifications, competition and industry context are not assessed."] };
}
export function getResearchReport(id: string, preset: Preset, lens: Lens): ResearchReport | null {
  const company = DEMO_COMPANIES.find(c => c.id === id);
  return company ? buildResearchReport(company, preset, lens) : null;
}
export type ComparisonRow = { metric: MetricKey; label: string; unit: string; left: number | null; right: number | null; higher: "left" | "right" | "equal" | "unknown" };
export function compareResearch(left: ResearchReport, right: ResearchReport): ComparisonRow[] {
  if (!left.eligible || !right.eligible || left.companyId === right.companyId || left.snapshot !== right.snapshot || left.preset !== right.preset) return [];
  return METRICS.map(m => {
    const a = left.claims.find(c => c.metric === m.key), b = right.claims.find(c => c.metric === m.key);
    const comparable = a?.source.fiscalEnd != null && a.source.fiscalEnd === b?.source.fiscalEnd &&
      a.source.growthFrom === b?.source.growthFrom && a.source.valuationObservedOn === b?.source.valuationObservedOn;
    const l = a?.value ?? null, r = b?.value ?? null;
    return { metric: m.key, label: m.label, unit: m.unit, left: l, right: r,
      higher: !comparable || l === null || r === null ? "unknown" : l === r ? "equal" : l > r ? "left" : "right" };
  });
}

/** The planner may order claim IDs only. Every eligible claim must appear
 * exactly once, preventing cherry-picking, invented numbers and unseen claims.
 * The renderer always uses the original evidence; unknown/malformed output
 * fails closed to the deterministic report. */
export function validateClaimOrder(raw: unknown, report: ResearchReport): string[] | null {
  if (!report.eligible || typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1 || !("claimIds" in value)) return null;
    const ids = value.claimIds;
    if (!Array.isArray(ids) || ids.length !== report.claims.length || ids.some(id => typeof id !== "string")) return null;
    const known = new Set(report.claims.map(c => c.id));
    return new Set(ids).size === known.size && ids.every(id => known.has(id)) ? ids as string[] : null;
  } catch { return null; }
}
export function orderClaims(report: ResearchReport, order: string[] | null): EvidenceClaim[] {
  const valid = order && validateClaimOrder(JSON.stringify({ claimIds: order }), report);
  return valid ? valid.map(id => report.claims.find(c => c.id === id)!) : report.claims;
}

export type ResearchFinding = { code: string; title: string; explanation: string; evidenceIds: string[]; question: string };

/** Cross-metric findings are rule-based and require both facts at the same
 * cutoff. Missing values can never trigger a financial conclusion. */
export function crossCheckFindings(report: ResearchReport): ResearchFinding[] {
  if (!report.eligible) return [];
  const c = (key: MetricKey) => report.claims.find(claim => claim.metric === key);
  const growth = c("profitGrowth"), conversion = c("cashConversion"), fcf = c("fcfMargin"),
    debt = c("debtRevenue"), multiple = c("earningsMultiple"), revenue = c("revenueGrowth");
  const findings: ResearchFinding[] = [];
  const add = (code: string, title: string, explanation: string, evidence: (EvidenceClaim | undefined)[], question: string) => {
    if (evidence.some(item => !item || item.kind === "unknown" || item.value === null)) return;
    findings.push({ code, title, explanation, evidenceIds: evidence.map(item => item!.id), question });
  };
  if (growth?.kind === "strength" && conversion?.kind === "risk") add("profit-cash-gap", "Profit growth vs cash conversion",
    "Historical income growth passes the example threshold, while operating cash conversion does not. Growth alone is insufficient to establish earnings quality.",
    [growth, conversion], "Investigate working-capital movements and non-cash earnings components.");
  if (conversion?.kind === "strength" && fcf?.kind === "risk") add("cash-flow-gap", "Operating cash vs free cash flow",
    "Operating cash conversion passes but free cash flow margin misses the example threshold. Cash generation after investment needs further review.",
    [conversion, fcf], "Investigate capital expenditure and the definition of reported free cash flow.");
  if (fcf?.kind === "risk" && debt?.kind === "risk") add("funding-pressure", "Cash generation and balance-sheet pressure",
    "Both free cash flow margin and reported debt less cash relative to revenue miss their example thresholds. This is a limited diagnostic, not a liquidity or solvency conclusion.",
    [fcf, debt], "Investigate debt maturities, interest coverage and available financing.");
  if (growth?.kind === "strength" && multiple?.kind === "risk") add("growth-valuation-gap", "Growth vs valuation",
    "Historical profit growth meets the example threshold, but the annual earnings multiple exceeds its limit. Growth does not establish attractive valuation.",
    [growth, multiple], "Investigate valuation assumptions and whether growth is sustainable.");
  if (revenue?.kind === "strength" && growth?.kind === "risk") add("revenue-profit-gap", "Revenue vs profit growth",
    "Revenue growth meets the example threshold but income growth misses it. This is a reason to investigate the cost structure, not proof of any particular cause.",
    [revenue, growth], "Investigate margins, non-operating items and changes in share count.");
  if (growth?.kind === "strength" && conversion?.kind === "strength" && fcf?.kind === "strength") add("cash-supported-growth", "Growth and cash diagnostics align",
    "Profit growth, cash conversion and free cash flow margin meet their example thresholds. These limited historical measures do not prove that reported earnings are reliable or sustainable.",
    [growth, conversion, fcf], "Check audit notes, accounting policies, customer concentration and recurring versus one-off earnings.");
  return findings;
}
