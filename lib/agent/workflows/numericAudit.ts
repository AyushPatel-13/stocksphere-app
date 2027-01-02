import type { Evidence } from "./citations";

type Unit = "money" | "percent" | "multiple" | "count";
type Rule = { key: string; alias: string; unit: Unit; scope?: "statement" | "quality" };
const RULES: Rule[] = [
  { key: "returnPct", alias: "(?:price |1[- ]year )?return(?:s)?", unit: "percent" },
  { key: "maxDrawdownPct", alias: "(?:maximum|max) drawdown", unit: "percent" },
  { key: "changePercent", alias: "(?:session|daily|day) change(?: percent)?", unit: "percent" },
  { key: "previousClose", alias: "previous close", unit: "money" },
  { key: "week52High", alias: "52[- ]week high", unit: "money" },
  { key: "week52Low", alias: "52[- ]week low", unit: "money" },
  { key: "dayHigh", alias: "day(?:'s)? high", unit: "money" },
  { key: "dayLow", alias: "day(?:'s)? low", unit: "money" },
  { key: "price", alias: "(?:latest |current |share |stock )?price|trades at|trading at", unit: "money" },
  { key: "peFy", alias: "(?:fiscal[- ]year|FY) P/E(?: ratio)?", unit: "multiple" },
  { key: "pe", alias: "(?:TTM )?P/E(?: ratio)?|price[- ]to[- ]earnings(?: ratio)?", unit: "multiple" },
  { key: "pb", alias: "P/B(?: ratio)?|price[- ]to[- ]book(?: ratio)?", unit: "multiple" },
  { key: "eps", alias: "(?:TTM )?EPS|earnings per share", unit: "money" },
  { key: "earningsYieldPct", alias: "earnings yield", unit: "percent" },
  { key: "dividendYield", alias: "dividend yield", unit: "percent" },
  { key: "roe", alias: "ROE|return on equity", unit: "percent" },
  { key: "roa", alias: "ROA|return on assets", unit: "percent" },
  { key: "roce", alias: "ROCE|return on capital employed", unit: "percent" },
  { key: "evToEbitda", alias: "EV/EBITDA", unit: "multiple" },
  { key: "volume", alias: "(?:trading )?volume", unit: "count" },
  { key: "revenueGrowthPct", alias: "revenue growth", unit: "percent", scope: "statement" },
  { key: "netIncomeGrowthPct", alias: "net (?:income|profit) growth", unit: "percent", scope: "statement" },
  { key: "netMarginPct", alias: "net (?:profit )?margin", unit: "percent", scope: "statement" },
  { key: "revenue", alias: "revenue", unit: "money", scope: "statement" },
  { key: "netIncome", alias: "net (?:income|profit)", unit: "money", scope: "statement" },
  { key: "totalDebt", alias: "total debt", unit: "money", scope: "statement" },
  { key: "cash", alias: "cash equivalents|cash and cash equivalents", unit: "money", scope: "statement" },
  { key: "operatingCashFlow", alias: "operating cash flow", unit: "money", scope: "statement" },
  { key: "freeCashFlow", alias: "free cash flow", unit: "money", scope: "statement" },
  { key: "revenueCagrPct", alias: "revenue CAGR", unit: "percent", scope: "quality" },
  { key: "netIncomeCagrPct", alias: "net (?:income|profit) CAGR", unit: "percent", scope: "quality" },
  { key: "operatingMarginPct", alias: "operating margin", unit: "percent", scope: "quality" },
  { key: "freeCashFlowMarginPct", alias: "free cash flow margin", unit: "percent", scope: "quality" },
  { key: "operatingCashToNetIncomePct", alias: "operating cash flow / (?:positive )?net income|cash conversion", unit: "percent", scope: "quality" },
  { key: "reportedDebtLessCash", alias: "reported debt (?:minus|less) cash(?: equivalents)?", unit: "money", scope: "quality" },
];

type Claim = { rule: Rule; start: number; end: number; number: string; currency?: string; suffix?: string; period?: string };
type Fact = { value: number; currency: unknown; period?: string; fiscalEnd?: unknown };
export type NumericIssue = { metric: string; reason: "missing_citation" | "unknown_citation" | "missing_metric" | "ambiguous_metric" | "unit_mismatch" | "value_mismatch" | "unsupported_format" };
const CITATION = /[[【]\s*(E\d+(?:\s*[,;]\s*E\d+)*)\s*(?:†[^\]】\n]*)?[\]】]/;
const row = (v: unknown): Record<string, unknown> | null => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const CURRENCY = "(?:₹|US\\$|\\$|€|£|INR|USD|EUR|GBP|JPY|CAD|AUD|CHF|CNY)";
const NUM = "[+−-]?(?:\\d{1,3}(?:,\\d{2,3})*,\\d{3}|\\d+)(?:\\.\\d+)?(?:e[+−-]?\\d+)?";
const SUFFIX = "(?:%|percent|[x×]|bps|basis points|lakh crore|lakh cr|crores?|cr|lakhs?|millions?|billions?|trillions?|[kmbt]|" + CURRENCY + ")";
const patterns = RULES.map(rule => ({
  rule,
  pattern: new RegExp(
    "(?<![\\w/])(?:(annual|quarterly)\\s+)?(?:" + rule.alias + ")(?![\\w/])" +
    "(?:\\s*\\(%\\))?[\\s*|:=]*(?:(?:is|was|of|at|stood at)\\s+)?[~≈]?\\s*" +
    "(" + CURRENCY + ")?\\s*(" + NUM + ")(?![\\d,]|\\.\\d)" +
    "(?:\\s*(" + SUFFIX + ")(?![\\w]))?", "gi")
}));

function extract(line: string): Claim[] {
  const matches = patterns.flatMap(({ rule, pattern }) => [...line.matchAll(pattern)].map(m => ({
    rule, start: m.index, end: m.index + m[0].length, period: m[1], currency: m[2], number: m[3], suffix: m[4],
  })));
  // More specific labels win over an overlapping shorter alias.
  const sorted = matches.sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Claim[] = [];
  for (const m of sorted) if (!result.some(r => m.start < r.end && m.end > r.start)) result.push(m);
  return result;
}

function facts(evidence: Evidence, rule: Rule): Fact[] {
  const data = row(evidence.data);
  const out: Fact[] = [];
  const add = (value: unknown, currency: unknown, period?: string, fiscalEnd?: unknown) => {
    if (finite(value)) out.push({ value, currency, period, fiscalEnd });
  };
  if (rule.scope === "statement") {
    if (!data) return [];
    for (const period of ["annual", "quarterly"]) {
      const report = row(data[period]);
      if (!report) continue;
      const value = report[rule.key] ?? row(report.yearOverYear)?.[rule.key];
      add(value, data.reportingCurrency, period, report.fiscalEnd);
    }
  } else if (rule.scope === "quality") {
    const quality = row(data?.financialQuality);
    if (quality) add(quality[rule.key], quality.reportingCurrency, "annual", quality.fiscalEnd);
  } else {
    // Never recursively search arbitrary news or strings for a coincidental number.
    for (const item of Array.isArray(evidence.data) ? evidence.data : [evidence.data]) {
      const record = row(item);
      if (record) add(record[rule.key], record.currency);
    }
  }
  return out;
}

const currencyCode = (v: string) => ({ "₹": "INR", "$": "USD", "US$": "USD", "€": "EUR", "£": "GBP" }[v.toUpperCase()] ?? v.toUpperCase());
const isCurrency = (s: string) => new RegExp("^" + CURRENCY + "$", "i").test(s);

function matchesUnit(claim: Claim, fact: Fact): boolean {
  const suffix = claim.suffix?.toLowerCase();
  if (claim.currency && claim.rule.unit !== "money") return false;
  if (claim.currency && currencyCode(claim.currency) !== fact.currency) return false;
  if (!suffix) return true; // bare numbers carry the metric's conventional unit
  if (claim.rule.unit === "money") return isCurrency(suffix) && currencyCode(suffix) === fact.currency;
  if (claim.rule.unit === "percent") return suffix === "%" || suffix === "percent";
  if (claim.rule.unit === "multiple") return suffix === "x" || suffix === "×";
  return false; // scaled amounts and unsupported units never silently convert
}

function valueMatches(raw: string, observed: number): boolean {
  const unformatted = raw.replace(/,/g, "").replace(/−/g, "-");
  const value = Number(unformatted);
  if (!finite(value)) return false;
  if (value === observed) return true;
  // Never turn a small nonzero value into a purported zero. Require exact sign.
  if (value === 0 || Math.sign(value) !== Math.sign(observed)) return false;
  const decimal = /\.(\d+)$/.exec(unformatted);
  if (!decimal) return false;
  const tolerance = 0.5 * 10 ** -decimal[1].length;
  return Math.abs(value - observed) <= tolerance + Number.EPSILON * Math.abs(value);
}

/**
 * Bounded audit of explicitly labelled numeric claims in single-company notes.
 * It is a precision check, not general semantic entailment. Only values from
 * the cited structured field can support a claim, never arbitrary prose or a
 * number from a different metric. Fiscal periods must be disambiguated.
 * No external calls or new evidence; no claim of complete coverage.
 */
export function auditNumericClaims(answer: string, evidence: Evidence[]): { checked: number; issues: NumericIssue[] } {
  const byId = new Map(evidence.map(item => [item.id, item]));
  let checked = 0;
  const issues: NumericIssue[] = [];
  for (const line of answer.split("\n")) {
    const claims = extract(line);
    for (let i = 0; i < claims.length; i++) {
      const claim = claims[i];
      checked++;
      const report = (reason: NumericIssue["reason"]) => issues.push({ metric: claim.rule.key, reason });
      // A citation must follow this claim, before the next claim or sentence.
      const remainder = line.slice(claim.end, claims[i + 1]?.start ?? line.length);
      if (/^\s*(?:[–—-]|to)\s*[+−-]?\d/i.test(remainder)) { report("unsupported_format"); continue; }
      const segment = remainder.split(/(?:[!?;]|\.(?=\s+|$))/)[0];
      const citation = CITATION.exec(segment);
      if (!citation) { report("missing_citation"); continue; }
      const cited = citation[1].split(/\s*[,;]\s*/).map(id => byId.get(id));
      if (cited.some(x => !x)) { report("unknown_citation"); continue; }
      const context = segment.slice(0, citation.index);
      const period = claim.period?.toLowerCase() ?? (/\bquarter(?:ly)?\b/i.test(context) ? "quarterly" : /\b(?:annual|FY|fiscal year)\b/i.test(context) ? "annual" : undefined);
      const dates: readonly string[] = context.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
      const candidates = [...new Set(cited as Evidence[])].flatMap(item => facts(item, claim.rule))
        .filter(f => (!f.period || !period || f.period === period) &&
          (!f.period || dates.length === 0 || dates.includes(String(f.fiscalEnd))));
      if (!candidates.length) { report("missing_metric"); continue; }
      if (candidates.length !== 1) { report("ambiguous_metric"); continue; }
      const fact = candidates[0];
      if (!matchesUnit(claim, fact)) { report("unit_mismatch"); continue; }
      if (!valueMatches(claim.number, fact.value)) { report("value_mismatch"); }
    }
  }
  return { checked, issues };
}
