/** Passive quote observations from this server instance, not a global uptime monitor. */
export type QuoteProvider = "Upstox" | "Yahoo chart" | "Twelve Data" | "Alpha Vantage" | "Yahoo quote";
export type QuoteObservation = {
  result: "not_observed" | "priced" | "no_quote";
  checkedAt: string | null;
  lastPricedAt: string | null;
};

const PROVIDERS: QuoteProvider[] = ["Upstox", "Yahoo chart", "Twelve Data", "Alpha Vantage", "Yahoo quote"];

export function createProviderObservations(now = Date.now) {
  const data = new Map<QuoteProvider, QuoteObservation>();
  function record(provider: QuoteProvider, priced: boolean) {
    const checkedAt = new Date(now()).toISOString();
    data.set(provider, { result: priced ? "priced" : "no_quote", checkedAt,
      lastPricedAt: priced ? checkedAt : data.get(provider)?.lastPricedAt ?? null });
  }
  function snapshot(): Record<QuoteProvider, QuoteObservation> {
    return Object.fromEntries(PROVIDERS.map(provider => [
      provider, { ...(data.get(provider) ?? { result: "not_observed", checkedAt: null, lastPricedAt: null }) },
    ])) as Record<QuoteProvider, QuoteObservation>;
  }
  async function observe<T>(provider: QuoteProvider, load: () => Promise<T | null>): Promise<T | null> {
    try {
      const value = await load();
      record(provider, value !== null);
      return value;
    } catch {
      record(provider, false);
      return null;
    }
  }
  return { record, snapshot, observe };
}
export const providerObservations = createProviderObservations();
