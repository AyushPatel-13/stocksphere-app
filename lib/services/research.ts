const round = (n: number) => Math.round(n * 100) / 100;

export function earningsYield(pe: number | null | undefined) {
  return pe && pe > 0 && Number.isFinite(100 / pe) && Number.isFinite(pe) ? round(100 / pe) : null;
}

/** Daily observations only. Wilder smoothing starts with 14 close-to-close moves. */
export function dailyTrend(candles: readonly { t: number; c: number }[]) {
  const days = new Map<string, number>();
  for (const { t, c } of [...candles].sort((a, b) => a.t - b.t)) {
    if (Number.isFinite(new Date(t).getTime()) && Number.isFinite(c) && c > 0) {
      days.set(new Date(t).toISOString().slice(0, 10), c);
    }
  }
  const prices = [...days.values()];
  if (prices.length < 15) return null;
  const sma = (n: number) => prices.length < n ? null :
    round(prices.slice(-n).reduce((sum, price) => sum + price, 0) / n);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < prices.length; i++) {
    const delta = prices[i] - prices[i - 1];
    const weight = i <= 14 ? i : 14;
    gain += (Math.max(delta, 0) - gain) / weight;
    loss += (Math.max(-delta, 0) - loss) / weight;
  }
  return {
    asOf: [...days.keys()].at(-1)!,
    sma50: sma(50),
    sma200: sma(200),
    rsi14: gain + loss === 0 ? null : round(100 * gain / (gain + loss)),
  };
}
