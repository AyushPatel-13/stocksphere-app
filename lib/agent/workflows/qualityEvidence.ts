import type { Evidence } from "./citations";

/** Render the calculated figures independently of the model. All labels are
 * controlled by us; never echo arbitrary strings from financial records. */
export function financialQualityLines(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const q = value as Record<string, unknown>;
  const date = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  if (!date(q.fiscalEnd) || typeof q.reportingCurrency !== "string" || !/^[A-Z]{3}$/.test(q.reportingCurrency)) return [];
  const fmt = (v: unknown, suffix: string) => typeof v === "number" && Number.isFinite(v) ? `${v}${suffix}` : "Unavailable";
  const growthWindow = date(q.growthFrom) && (q.growthYears === 2 || q.growthYears === 3)
    ? ` (FY ${q.growthFrom} to ${q.fiscalEnd}; ${q.growthYears} years)` : "";
  return [
    `Fiscal year ended ${q.fiscalEnd} · reporting currency ${q.reportingCurrency}${q.staleAnnual === true ? " · Older fiscal data (over 550 days); do not treat as current" : ""}`,
    `Revenue CAGR${growthWindow}: ${fmt(growthWindow ? q.revenueCagrPct : null, "%")}`,
    `Net income CAGR${growthWindow}: ${fmt(growthWindow ? q.netIncomeCagrPct : null, "%")}`,
    `Operating margin: ${fmt(q.operatingMarginPct, "%")}`,
    `Free cash flow margin: ${fmt(q.freeCashFlowMarginPct, "%")}`,
    `Operating cash flow / positive net income: ${fmt(q.operatingCashToNetIncomePct, "%")}`,
    `Reported debt minus cash equivalents (unscaled ${q.reportingCurrency}): ${fmt(q.reportedDebtLessCash, "")}`,
    "Historical diagnostics, not a rating. Cash flow and debt metrics have different meanings for banks and other financial businesses; no cross-sector ranking or forecast.",
  ];
}

export function financialQualityAppendix(evidence: Evidence[]): string {
  // Research and debate each have one statements item. Do not infer comparisons.
  for (const e of evidence) {
    if (!e.data || typeof e.data !== "object" || Array.isArray(e.data)) continue;
    const lines = financialQualityLines((e.data as Record<string, unknown>).financialQuality);
    if (lines.length) {
      const source = e.source.replace(/[\r\n\t\[\]()*_`|<>]/g, " ").slice(0, 200);
      const fetched = Date.parse(e.fetchedAt);
      const when = Number.isFinite(fetched) ? " · retrieved " + new Date(fetched).toISOString() : "";
      return ["**Financial quality — calculated by StockSphere**", ...lines.map(line => "- " + line),
        "Source: " + source + when].join("\n");
    }
  }
  return "";
}
