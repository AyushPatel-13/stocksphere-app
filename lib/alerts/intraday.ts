import { marketSession } from "../markets/session";
import { resolveAsset } from "../services/history";
import { instrumentKey, marketOf, type AlertInstrument, type AlertMarket, type PricedQuote } from "./quotes";
import { checkAlertInput, evaluateAlert, type AlertInput } from "./rules";
import { dayKey, STALE_MS, type QuoteSource } from "./service";

export const INTRADAY_MAX_RULES = 100;
export const INTRADAY_MAX_INSTRUMENTS = 20;
const PRICE_CONDITIONS = new Set(["above", "below", "day_up", "day_down", "move_pct"]);
const FIXTURE_FIELDS = new Set(["assetType", "symbol", "condition", "threshold", "referencePrice", "repeatMode", "createdAt", "lastCheckedAt", "lastFiredQuoteTime"]);

export type IntradayFixture = AlertInput & {
  createdAt: number;
  lastCheckedAt: number | null;
  lastFiredQuoteTime: number | null;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validTime(value: unknown, now: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= now;
}

/** Synthetic rules only. No account IDs, saved alerts, or private context. */
export function parseIntradayFixtures(input: unknown, now: number): IntradayFixture[] | null {
  if (!record(input) || Object.keys(input).length !== 1 || !Array.isArray(input.rules) || input.rules.length === 0 || input.rules.length > INTRADAY_MAX_RULES) return null;
  const out: IntradayFixture[] = [];
  for (const raw of input.rules) {
    if (!record(raw) || Object.keys(raw).some((key) => !FIXTURE_FIELDS.has(key))) return null;
    if (raw.threshold != null && typeof raw.threshold !== "number") return null;
    if (raw.repeatMode !== undefined && raw.repeatMode !== "once" && raw.repeatMode !== "every_session") return null;
    const checked = checkAlertInput({
      assetType: raw.assetType, symbol: raw.symbol, condition: raw.condition, threshold: raw.threshold,
      repeatMode: raw.repeatMode,
      currentPrice: raw.condition === "move_pct" && typeof raw.referencePrice === "number" ? raw.referencePrice : null,
    });
    if (!checked.ok) return null;
    const createdAt = raw.createdAt ?? now - 24 * 60 * 60_000;
    const lastCheckedAt = raw.lastCheckedAt ?? null;
    const lastFiredQuoteTime = raw.lastFiredQuoteTime ?? null;
    if (!validTime(createdAt, now) ||
        (lastCheckedAt !== null && (!validTime(lastCheckedAt, now) || lastCheckedAt < createdAt)) ||
        (lastFiredQuoteTime !== null && (!validTime(lastFiredQuoteTime, now) || lastFiredQuoteTime < createdAt))) return null;
    out.push({ ...checked.value, createdAt, lastCheckedAt, lastFiredQuoteTime });
  }
  return out;
}

export type IntradayReport = {
  rules: number;
  instruments: number;
  eligible: number;
  closed: number;
  deferredDaily: number;
  deferredBudget: number;
  unpriced: number;
  stale: number;
  unchanged: number;
  alreadyFired: number;
  evaluated: number;
  wouldTrigger: number;
  providerFailed: boolean;
};

/** Bounded shadow evaluation. No store, writes, AI, or notification delivery.
 * The caller owns the samples; a 52-week range or event rule stays daily.
 */
export type IntradayEvaluation = { rule: IntradayFixture; quote: PricedQuote; market: AlertMarket; triggered: boolean; value: number | null };

export async function evaluateIntraday(fixtures: IntradayFixture[], quotes: QuoteSource, clock = Date.now): Promise<{ report: IntradayReport; evidence: IntradayEvaluation[] }> {
  const evidence: IntradayEvaluation[] = [];
  if (fixtures.length > INTRADAY_MAX_RULES) throw new Error("Too many intraday fixtures");
  const start = clock();
  const report: IntradayReport = { rules: fixtures.length, instruments: 0, eligible: 0, closed: 0, deferredDaily: 0, deferredBudget: 0, unpriced: 0, stale: 0, unchanged: 0, alreadyFired: 0, evaluated: 0, wouldTrigger: 0, providerFailed: false };
  const instruments = new Map<string, AlertInstrument>();
  const candidates: { rule: IntradayFixture; key: string; market: AlertMarket }[] = [];

  // Prioritize the least recently checked fixture, with stable input order for ties.
  for (const rule of [...fixtures].sort((a, b) => (a.lastCheckedAt ?? 0) - (b.lastCheckedAt ?? 0))) {
    if (!PRICE_CONDITIONS.has(rule.condition) || rule.assetType === "ipo") { report.deferredDaily++; continue; }
    const asset = resolveAsset(rule.assetType, rule.symbol);
    if (!asset) { report.unpriced++; continue; }
    const market = marketOf(asset);
    if (market === "OTHER") { report.deferredDaily++; continue; }
    if (market !== "CRYPTO" && marketSession(market, start).scheduled !== "open") { report.closed++; continue; }
    report.eligible++;
    const key = instrumentKey(rule);
    if (!instruments.has(key)) {
      if (instruments.size >= INTRADAY_MAX_INSTRUMENTS) { report.deferredBudget++; continue; }
      instruments.set(key, { assetType: rule.assetType, symbol: rule.symbol });
    }
    candidates.push({ rule, key, market });
  }

  report.instruments = instruments.size;
  if (!candidates.length) return { report, evidence };
  let priced: Awaited<ReturnType<QuoteSource>>;
  try {
    priced = await quotes([...instruments.values()]);
  } catch {
    report.providerFailed = true;
    report.unpriced += candidates.length;
    return { report, evidence };
  }
  // Freshness is measured after the network request, not before it.
  const now = clock();
  for (const { rule, key, market } of candidates) {
    const quote = priced.get(key);
    if (!quote) { report.unpriced++; continue; }
    if (!Number.isFinite(quote.price) || quote.price <= 0 ||
        !Number.isFinite(quote.quoteTime) || quote.quoteTime <= 0 || quote.quoteTime > now ||
        now - quote.quoteTime > STALE_MS || dayKey(quote.quoteTime, market) !== dayKey(now, market)) {
      report.stale++; continue;
    }
    if (quote.quoteTime <= Math.max(rule.createdAt, rule.lastCheckedAt ?? 0)) { report.unchanged++; continue; }
    if (rule.repeatMode === "every_session" && rule.lastFiredQuoteTime !== null &&
        dayKey(rule.lastFiredQuoteTime, market) === dayKey(quote.quoteTime, market)) { report.alreadyFired++; continue; }
    if ((rule.condition === "day_up" || rule.condition === "day_down") && !Number.isFinite(quote.changePercent)) {
      report.unpriced++; continue;
    }
    report.evaluated++;
    const outcome = evaluateAlert(rule, quote);
    if (outcome.triggered) report.wouldTrigger++;
    evidence.push({ rule, quote, market, ...outcome });
  }
  return { report, evidence };
}

export async function runIntradayShadow(fixtures: IntradayFixture[], quotes: QuoteSource, clock = Date.now): Promise<IntradayReport> {
  return (await evaluateIntraday(fixtures, quotes, clock)).report;
}
