import { calculateFinancialQuality } from "./financialQuality";
import type { Statements, StatementPeriod } from "../../apis/yahooStatements";

/** Compact fiscal evidence for AI. Amounts are in the reporting currency, not trading currency. */
const FIELDS = ["revenue", "grossProfit", "operatingIncome", "netIncome", "totalDebt", "cash", "operatingCashFlow", "freeCashFlow"] as const;
type Field = typeof FIELDS[number];
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (n: number) => Math.round(n * 100) / 100;
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

function reported(period: StatementPeriod) {
  const values: Partial<Record<Field, number>> = {};
  for (const field of FIELDS) {
    const value = period.values[field];
    if (finite(value)) values[field] = value;
  }
  return { fiscalEnd: period.asOf, ...values };
}

function yearOverYear(current: StatementPeriod, previous: StatementPeriod | undefined) {
  if (!previous) return null;
  const days = (Date.parse(current.asOf) - Date.parse(previous.asOf)) / 86_400_000;
  // No "annual growth" for missing or irregular fiscal years.
  if (days < 330 || days > 400) return null;
  const rates: { revenueGrowthPct?: number; netIncomeGrowthPct?: number } = {};
  for (const [key, output] of [["revenue", "revenueGrowthPct"], ["netIncome", "netIncomeGrowthPct"]] as const) {
    const a = current.values[key], b = previous.values[key];
    // Growth from a loss or a zero denominator is not an informative percentage.
    if (finite(a) && finite(b) && a >= 0 && b > 0 && finite(round((a / b - 1) * 100))) rates[output] = round((a / b - 1) * 100);
  }
  return Object.keys(rates).length ? { previousFiscalEnd: previous.asOf, ...rates } : null;
}

function periods(rows: StatementPeriod[]) {
  return rows.filter(row => validDate(row.asOf) && FIELDS.some(key => finite(row.values[key])))
    .slice().sort((a, b) => a.asOf.localeCompare(b.asOf));
}

export function summariseStatements(statements: Statements | null, qualityNow?: number) {
  // The adapter returns null currency when reported currencies conflict or are unknown.
  if (!statements?.currency || !/^[A-Z]{3}$/.test(statements.currency)) return null;
  const annual = periods(statements.annual);
  const quarterly = periods(statements.quarterly);
  const latest = annual.at(-1);
  const quarter = quarterly.at(-1);
  if (!latest && !quarter) return null;
  const margin = (p: StatementPeriod) => {
    const { netIncome, revenue } = p.values;
    if (!finite(netIncome) || !finite(revenue) || revenue <= 0) return null;
    const result = round(netIncome / revenue * 100);
    return finite(result) ? result : null;
  };
  const quality = qualityNow === undefined ? null : calculateFinancialQuality(statements, qualityNow);
  return {
    ...(quality ? { financialQuality: quality } : {}),
    reportingCurrency: statements.currency,
    unit: "unscaled reported currency units",
    annual: latest ? { ...reported(latest), netMarginPct: margin(latest), yearOverYear: yearOverYear(latest, annual.at(-2)) } : null,
    quarterly: quarter ? { ...reported(quarter), netMarginPct: margin(quarter), yearOverYear: yearOverYear(quarter, quarterly.find(p => {
      const days = (Date.parse(quarter.asOf) - Date.parse(p.asOf)) / 86_400_000;
      return days >= 330 && days <= 400;
    })) } : null,
  };
}
