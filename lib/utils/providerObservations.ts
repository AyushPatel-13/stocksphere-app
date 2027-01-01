/** Passive quote observations from this server instance, not a global uptime monitor. */
export type QuoteProvider = "Upstox" | "Yahoo chart" | "Twelve Data" | "Alpha Vantage" | "Yahoo quote";
export type QuoteObservation = {
  result: "not_observed" | "priced" | "no_quote";
  checkedAt: string | null;
  lastPricedAt: string | null;
};

const PROVIDERS: QuoteProvider[] = ["Upstox", "Yahoo chart", "Twelve Data", "Alpha Vantage", "Yahoo quote"];

// Bounded rolling samples of operation time (including resolution/fallback work
// inside the observed call), not a global network latency or availability SLA.
const LATENCY_WINDOW = 64;
export function createProviderObservations(now = Date.now, clock = () => performance.now()) {
  const data = new Map<QuoteProvider, QuoteObservation>();
  const latency = new Map<QuoteProvider, number[]>();
  function record(provider: QuoteProvider, priced: boolean, durationMs?: number) {
    if (typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0) {
      const values = latency.get(provider) ?? [];
      values.push(durationMs);
      if (values.length > LATENCY_WINDOW) values.shift();
      latency.set(provider, values);
    }
    const checkedAt = new Date(now()).toISOString();
    data.set(provider, { result: priced ? "priced" : "no_quote", checkedAt,
      lastPricedAt: priced ? checkedAt : data.get(provider)?.lastPricedAt ?? null });
  }
  function snapshot(): Record<QuoteProvider, QuoteObservation> {
    return Object.fromEntries(PROVIDERS.map(provider => [
      provider, { ...(data.get(provider) ?? { result: "not_observed", checkedAt: null, lastPricedAt: null }) },
    ])) as Record<QuoteProvider, QuoteObservation>;
  }
  function latencySnapshot() {
    return Object.fromEntries(PROVIDERS.map(provider => {
      const values = [...(latency.get(provider) ?? [])].sort((a, b) => a - b);
      const percentile = (p: number) => values.length ? Math.round(values[Math.ceil(values.length * p) - 1]) : null;
      return [provider, { samples: values.length, p50Ms: percentile(.5), p95Ms: percentile(.95) }];
    }));
  }
  async function observe<T>(provider: QuoteProvider, load: () => Promise<T | null>): Promise<T | null> {
    const start = clock();
    try {
      const value = await load();
      record(provider, value !== null, clock() - start);
      return value;
    } catch {
      record(provider, false, clock() - start);
      return null;
    }
  }
  return { record, snapshot, latencySnapshot, observe };
}
export const providerObservations = createProviderObservations();
