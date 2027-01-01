import { earningsYield } from "@/lib/services/research";
import { z } from "zod";
import { financialsProviderFor } from "@/lib/providers/financials";
import { getFinancials } from "@/lib/services/financials";
import { getMarketQuote } from "@/lib/providers/market.provider";
import { fiftyTwoWeekRange, getHistory, resolveAsset } from "@/lib/services/history";
import { getYahooDividends, getYahooFundamentals, type YahooDividends, type YahooFundamentals } from "@/lib/apis/yahooFundamentals";
import { buildFiscalYearPe, buildKeyStats, formatMarketCap, peBasis } from "@/lib/services/keyStats";
import { ToolDefinition, FinancialMetrics, okResult, failResult } from "../types";

// Note: lib/services/financials.ts routes Indian symbols (.NS/.BSE) through
// Upstox and everything else through Finnhub, but it does not surface which of
// those actually answered, so this source label stays generic rather than
// claiming a specific provider.
const SOURCE = "StockSphere Financials Service";

const argsSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
});

export type FinancialsToolArgs = z.infer<typeof argsSchema>;

function toNullable(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

// Exported for direct unit testing: asserts undefined/non-numeric fields
// become null, never 0, and that an all-null result is treated as "no data".
export function mapFinancialMetrics(raw: {
  marketCap?: unknown;
  pe?: unknown;
  pb?: unknown;
  eps?: unknown;
  dividendYield?: unknown;
  week52High?: unknown;
  week52Low?: unknown;
  roe?: unknown;
  roa?: unknown;
  roce?: unknown;
  evToEbitda?: unknown;
}): FinancialMetrics {
  return {
  marketCap: toNullable(raw.marketCap),
  pe: toNullable(raw.pe),
  pb: toNullable(raw.pb),
  eps: toNullable(raw.eps),
  dividendYield: toNullable(raw.dividendYield),
  week52High: toNullable(raw.week52High),
  week52Low: toNullable(raw.week52Low),
  roe: toNullable(raw.roe),
  roa: toNullable(raw.roa),
  roce: toNullable(raw.roce),
  evToEbitda: toNullable(raw.evToEbitda),
};
}

function hasAnyMetric(metrics: FinancialMetrics): boolean {
  return Object.values(metrics).some((value) => value !== null);
}

export const financialsTool: ToolDefinition<FinancialsToolArgs, EnrichedFinancials> = {
  name: "get_financials",
  description:
    "Key metrics for a stock ticker: market cap (in the stock's own currency), P/E (pe, with peBasis), last fiscal-year P/E (peFy, with FY date in sources.peFy), earningsYieldPct (100 divided by positive pe, not peFy), EPS (TTM), dividend yield, 52-week high/low, P/B, ROE, ROA, ROCE, EV/EBITDA, with a `sources` entry saying where each figure came from. null means unavailable — say so, never zero.",
  parameters: {
    type: "object",
    properties: {
      symbol: {
        type: "string",
        description: "Stock ticker symbol, e.g. AAPL, TCS.NS, INFY.NS",
      },
    },
    required: ["symbol"],
  },
  argsSchema,
  async execute({ symbol }) {
    try {
      const enriched = await getEnrichedFinancials(symbol);
      if (!enriched || (!hasAnyMetric(mapFinancialMetrics(enriched)) && enriched.peFy === null)) {
        return failResult(SOURCE);
      }
      return okResult(enriched, SOURCE);
    } catch {
      return failResult(SOURCE);
    }
  },
};

/* ------------------------------------------------------------ enrichment */

export type EnrichedFinancials = FinancialMetrics & {
  currency: string | null;
  earningsYieldPct: number | null;
  peBasis: "TTM" | "Provider-reported" | null;
  /** Independently calculated using same-currency last fiscal-year net income. */
  peFy: number | null;
  /** Market cap as the market quotes it (₹ lakh crore / crore, $T / $B) — quote this. */
  marketCapDisplay: string | null;
  /** Where each non-null metric came from, so the answer can cite it. */
  sources: Partial<Record<keyof FinancialMetrics | "peFy", string>>;
};

export type EnrichDeps = {
  financials: (symbol: string) => Promise<Record<string, unknown> | null>;
  quote: (symbol: string) => Promise<{ price: number; currency: string } | null>;
  yahooSymbol: (symbol: string) => string | null;
  fundamentals: (yahooSymbol: string) => Promise<YahooFundamentals | null>;
  dividends: (yahooSymbol: string) => Promise<YahooDividends | null>;
  range52w: (symbol: string) => Promise<{ high: number; low: number; source?: string } | null>;
};

const defaultDeps: EnrichDeps = {
  financials: async (symbol) => (await getFinancials(symbol)) as Record<string, unknown> | null,
  quote: async (symbol) => {
    const q = await getMarketQuote(symbol);
    return q && typeof q.price === "number" && q.price > 0 ? { price: q.price, currency: q.currency ?? "" } : null;
  },
  yahooSymbol: (symbol) => resolveAsset("stock", symbol)?.yahoo ?? null,
  fundamentals: getYahooFundamentals,
  dividends: getYahooDividends,
  range52w: async (symbol) => {
    const asset = resolveAsset("stock", symbol);
    const history = asset ? await getHistory(asset, "1y") : null;
    const range = fiftyTwoWeekRange(history);
    if (!history || !range) return null;
    const reported = history.fiftyTwoWeekHigh === range.high && history.fiftyTwoWeekLow === range.low;
    return { ...range, source: reported ? `${history.source} (provider-reported 52-week range)` : `Price history (${history.source}, observed range only)` };
  },
};

/**
 * The provider's metrics (Upstox for India, Finnhub elsewhere) with the gaps
 * filled from real data, exactly as the stock page does (lib/services/keyStats):
 * market cap = price × shares outstanding, EPS and dividends from Yahoo, the
 * 52-week range from price history. Finnhub's market cap (in millions) is
 * replaced by the computed one so units are always the stock's currency.
 */
export async function getEnrichedFinancials(symbol: string, deps: EnrichDeps = defaultDeps): Promise<EnrichedFinancials | null> {
  const yahooSymbol = deps.yahooSymbol(symbol);
  const [raw, quote, fundamentals, dividends, range] = await Promise.all([
    deps.financials(symbol).catch(() => null),
    deps.quote(symbol).catch(() => null),
    yahooSymbol ? deps.fundamentals(yahooSymbol).catch(() => null) : Promise.resolve(null),
    yahooSymbol ? deps.dividends(yahooSymbol).catch(() => null) : Promise.resolve(null),
    deps.range52w(symbol).catch(() => null),
  ]);

  const base = raw ? mapFinancialMetrics(raw) : mapFinancialMetrics({});
  const providerName = financialsProviderFor(symbol);
  // Some companies report in another currency than they trade in (Yahoo gives
  // Infosys's EPS in USD against an INR price). That EPS can't be quoted in
  // the stock's currency or divided into its price, so it is left out.
  const currencyMismatch = !!(quote?.currency && fundamentals?.currency && quote.currency !== fundamentals.currency);
  const yahoo = fundamentals && currencyMismatch ? { ...fundamentals, epsTtm: null } : fundamentals;
  const stats = buildKeyStats({ price: quote?.price ?? null, provider: base, providerName, yahoo, dividends, currency: quote?.currency });

  const sources: EnrichedFinancials["sources"] = {};
  for (const key of Object.keys(base) as (keyof FinancialMetrics)[]) {
    if (base[key] !== null) sources[key] = providerName;
  }

  const currency = quote?.currency ?? fundamentals?.currency ?? null;
  const fiscal = buildFiscalYearPe(stats.marketCap, fundamentals, quote?.currency ?? null);
  const result: EnrichedFinancials = { ...base, currency, marketCapDisplay: null, earningsYieldPct: null, peBasis: peBasis(stats.pe), peFy: fiscal?.value ?? null, sources };
  if (fiscal) sources.peFy = fiscal.source;
  // Provider market caps (Finnhub: millions) are never mixed with computed ones.
  result.marketCap = stats.marketCap?.value ?? null;
  if (stats.marketCap) {
    sources.marketCap = stats.marketCap.source;
    result.marketCapDisplay = formatMarketCap(stats.marketCap.value, currency);
  }
  else delete sources.marketCap;
  for (const key of ["pe", "eps", "dividendYield"] as const) {
    if (stats[key]) {
      result[key] = stats[key]!.value;
      sources[key] = stats[key]!.source;
    }
  }
  // Non-positive provider P/E is not a valid valuation ratio.
  if (!stats.pe) {
    result.pe = null;
    delete sources.pe;
  }
  if (result.week52High === null && result.week52Low === null && range && Number.isFinite(range.high) && Number.isFinite(range.low) && range.low > 0 && range.high >= range.low) {
    result.week52High = range.high;
    result.week52Low = range.low;
    sources.week52High = sources.week52Low = range.source ?? "Price history (observed range, provider unspecified)";
  }
  result.earningsYieldPct = earningsYield(result.pe);
  return result;
}
