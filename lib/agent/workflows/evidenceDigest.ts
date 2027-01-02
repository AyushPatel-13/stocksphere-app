import type { Evidence } from "./citations";
import { financialQualityLines } from "./qualityEvidence";

/** Deterministic, limited fallback: no inferred figures or generated advice. */
const labels: Record<string, string> = {
  price: "Price", currency: "Currency", changePercent: "Session change (%)",
  previousClose: "Previous close", volume: "Volume", dayHigh: "Day high", dayLow: "Day low",
  pe: "P/E", pb: "P/B", eps: "EPS", marketCapDisplay: "Market cap",
  roe: "ROE", roa: "ROA", roce: "ROCE", dividendYield: "Dividend yield",
  earningsYieldPct: "Earnings yield (%)", week52High: "52-week high", week52Low: "52-week low",
  returnPct: "Price return (%)", maxDrawdownPct: "Maximum drawdown (%)", from: "From", to: "To",
  startDate: "Start date", endDate: "End date", peakDate: "Peak date", troughDate: "Trough date",
  totalValue: "Priced holdings value", totalInvested: "Invested (priced holdings)", totalPnl: "P/L (priced holdings)",
  totalPnlPct: "P/L (%)", top3WeightPct: "Top 3 weight (%)", effectiveHoldings: "Effective holdings",
  symbol: "Symbol", weightPct: "Weight (%)", pnlPct: "P/L (%)", priceAsOf: "Price as of",
  fiscalEnd: "Fiscal end", reportingCurrency: "Reporting currency", revenue: "Revenue", grossProfit: "Gross profit",
  operatingIncome: "Operating income", netIncome: "Net income", totalDebt: "Total debt", cash: "Cash",
  operatingCashFlow: "Operating cash flow", freeCashFlow: "Free cash flow", netMarginPct: "Net margin (%)",
  previousFiscalEnd: "Previous fiscal end", revenueGrowthPct: "Revenue growth (%)", netIncomeGrowthPct: "Net income growth (%)",
  quoteTimeStatus: "Quote timestamp status", asOf: "As of", headline: "Headline", publishedAt: "Published",
};

function plain(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/[[\]()*_`|<>]/g, "").slice(0, 240);
}

function scalar(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim()) return plain(value);
  return null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function fields(value: unknown): string {
  const row = record(value);
  if (!row) return "";
  return Object.entries(labels).flatMap(([key, label]) => {
    const item = scalar(row[key]);
    return item === null ? [] : [label + ": " + item];
  }).join(" · ");
}

function figures(data: unknown): string[] {
  if (Array.isArray(data)) return data.slice(0, 10).map(fields).filter(Boolean);
  const row = record(data);
  if (!row) return [];
  if (typeof row.reportingCurrency === "string") {
    return [fields(row) + " · Amounts in unscaled reported currency units", ...financialQualityLines(row.financialQuality), ...(["annual", "quarterly"] as const).flatMap(kind => {
      const period = record(row[kind]);
      if (!period) return [];
      const growth = fields(period.yearOverYear);
      return [kind + ": " + fields(period), ...(growth ? ["Year-over-year: " + growth] : [])];
    })].filter(Boolean);
  }
  const groups = Array.isArray(row.byCurrency) ? row.byCurrency : [];
  if (groups.length) {
    return groups.slice(0, 10).flatMap(group => {
      const g = record(group);
      if (!g) return [];
      const summary = fields(g);
      const holdings = Array.isArray(g.holdings) ? g.holdings.slice(0, 25).map(fields).filter(Boolean) : [];
      return [summary, ...holdings].filter(Boolean);
    });
  }
  // Keep the virtual ledger distinct from real holdings. No guessed valuation.
  const virtualCash = record(row.virtualCash);
  const realised = record(row.realisedPnlByCurrency);
  if (virtualCash || realised) {
    return [
      ...Object.entries(virtualCash ?? {}).flatMap(([currency, amount]) => typeof amount === "number" && Number.isFinite(amount) ? ["Virtual cash " + plain(currency) + ": " + amount] : []),
      ...Object.entries(realised ?? {}).flatMap(([currency, amount]) => typeof amount === "number" && Number.isFinite(amount) ? ["Realised virtual P/L " + plain(currency) + ": " + amount] : []),
    ];
  }
  const result = fields(row);
  return result ? [result] : [];
}

function sourceLink(url: string | null | undefined): string {
  if (!url || !/^https?:\/\/[^\s()[\]<>]+$/i.test(url)) return "";
  return " ([link](" + url + "))";
}

export function evidenceDigest(evidence: Evidence[], missing: string[], reason?: string): string {
  const lines = [(reason ?? "StockSphere AI couldn't write the note right now (the AI service is busy).") + " Here are the retrieved records, without an AI interpretation.", ""];
  for (const e of evidence) {
    const when = e.asOf ? "as of " + plain(e.asOf) : "fetched " + plain(e.fetchedAt);
    lines.push("**" + plain(e.title) + "**", ...figures(e.data).map(line => "- " + line),
      "Source: " + plain(e.source) + " · " + when + sourceLink(e.url), "");
  }
  if (missing.length) lines.push("**Unavailable or not covered**", ...missing.map(item => "- " + plain(item)), "");
  lines.push("This is general information, not investment advice.");
  return lines.join("\n");
}
