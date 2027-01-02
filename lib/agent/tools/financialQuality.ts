import type { Statements, StatementPeriod } from "../../apis/yahooStatements";

const DAY = 86_400_000;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const rounded = (v: number): number | null => {
  const result = Math.round(v * 100) / 100;
  return Number.isFinite(result) ? result : null;
};

function ratio(n: unknown, d: unknown): number | null {
  return finite(n) && finite(d) && d > 0 ? rounded(n / d * 100) : null;
}

export type FinancialQuality = {
  fiscalEnd: string;
  reportingCurrency: string;
  annualPeriods: number;
  growthFrom: string | null;
  growthYears: number | null;
  revenueCagrPct: number | null;
  netIncomeCagrPct: number | null;
  operatingMarginPct: number | null;
  freeCashFlowMarginPct: number | null;
  operatingCashToNetIncomePct: number | null;
  reportedDebtLessCash: number | null;
  staleAnnual: boolean;
};

/** Historical diagnostics only, not a score, a forecast, or a recommendation.
 * No new provider calls. Refuse ambiguous currency, duplicate or future dates.
 * Growth requires a contiguous run of >=3 reported fiscal years and positive
 * observations throughout. No quarter/annual mixing or estimated values.
 */
export function calculateFinancialQuality(statements: Statements | null, now: number): FinancialQuality | null {
  if (!statements?.currency || !/^[A-Z]{3}$/.test(statements.currency) || !finite(now)) return null;
  const rows = statements.annual.slice().sort((a, b) => a.asOf.localeCompare(b.asOf));
  if (!rows.length || rows.some(r => !validDate(r.asOf) || Date.parse(r.asOf) > now) ||
      new Set(rows.map(r => r.asOf)).size !== rows.length) return null;
  const latest = rows.at(-1)!;
  const contiguous: StatementPeriod[] = [latest];
  for (let i = rows.length - 2; i >= 0 && contiguous.length < 4; i--) {
    const gap = (Date.parse(contiguous[0].asOf) - Date.parse(rows[i].asOf)) / DAY;
    if (gap < 330 || gap > 400) break;
    contiguous.unshift(rows[i]);
  }
  const years = contiguous.length - 1;
  const cagr = (field: string) => {
    if (years < 2) return null;
    const values = contiguous.map(r => r.values[field]);
    if (!values.every((v): v is number => finite(v) && v > 0)) return null;
    return rounded((Math.pow(values.at(-1)! / values[0], 1 / years) - 1) * 100);
  };
  const v = latest.values;
  const debt = v.totalDebt, cash = v.cash;
  const revenueCagrPct = cagr("revenue");
  const netIncomeCagrPct = cagr("netIncome");
  const hasGrowth = revenueCagrPct !== null || netIncomeCagrPct !== null;
  const result: FinancialQuality = {
    fiscalEnd: latest.asOf, reportingCurrency: statements.currency,
    annualPeriods: contiguous.length, growthFrom: hasGrowth ? contiguous[0].asOf : null,
    growthYears: hasGrowth ? years : null, revenueCagrPct, netIncomeCagrPct,
    operatingMarginPct: ratio(v.operatingIncome, v.revenue),
    freeCashFlowMarginPct: ratio(v.freeCashFlow, v.revenue),
    operatingCashToNetIncomePct: ratio(v.operatingCashFlow, v.netIncome),
    reportedDebtLessCash: finite(debt) && finite(cash) && debt >= 0 && cash >= 0 ? rounded(debt - cash) : null,
    staleAnnual: now - Date.parse(latest.asOf) > 550 * DAY,
  };
  return [result.revenueCagrPct, result.netIncomeCagrPct, result.operatingMarginPct,
    result.freeCashFlowMarginPct, result.operatingCashToNetIncomePct, result.reportedDebtLessCash]
    .some(v => v !== null) ? result : null;
}

/** Opt-in preview only. No new use of externally supplied data before rights review. */
export function financialQualityPreviewEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.VERCEL_ENV === "preview" && env.AI_FINANCIAL_QUALITY_PREVIEW === "true";
}
