export type Signal = { id: string; availableOn: string; qualifies: boolean };
export type PriceFrame = { date: string; prices: Record<string, number> };
export type BacktestInput = { dataKind: "synthetic"; universe: string[]; frames: PriceFrame[]; signals: Signal[]; feeBps: number };
const date = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
export function runBacktest(input: BacktestInput) {
  const { universe, frames, signals, feeBps } = input;
  if (input.dataKind !== "synthetic" || !universe.length || universe.length > 20 || new Set(universe).size !== universe.length ||
      frames.length < 2 || frames.length > 120 || !Number.isFinite(feeBps) || feeBps < 0 || feeBps > 100 ||
      frames.some((f,i) => !date(f.date) || (i > 0 && f.date <= frames[i-1].date) || universe.some(id => !positive(f.prices[id]))) ||
      signals.some(s => !universe.includes(s.id) || !date(s.availableOn) || typeof s.qualifies !== "boolean") ||
      new Set(signals.map(s => JSON.stringify([s.id,s.availableOn]))).size !== signals.length) return null;
  const latest = (id: string, cutoff: string) => signals.filter(s => s.id === id && s.availableOn < cutoff).sort((a,b) => b.availableOn.localeCompare(a.availableOn))[0];
  let wealth = 100, benchmark = 100, peak = 100, benchmarkPeak = 100, maxDrawdown = 0, benchmarkDrawdown = 0;
  let previousWeights: Record<string, number> = {}, previousBench: Record<string, number> = {};
  const steps = [];
  for (let i = 0; i < frames.length - 1; i++) {
    const from = frames[i], to = frames[i+1];
    const selected = universe.filter(id => latest(id, from.date)?.qualifies === true); // strictly before execution, no same-day signal
    const targets = Object.fromEntries(selected.map(id => [id, 1 / selected.length]));
    const benchTargets = Object.fromEntries(universe.map(id => [id, 1 / universe.length]));
    const advance = (capital: number, before: Record<string, number>, target: Record<string, number>) => {
      const turnover = universe.reduce((s,id) => s + Math.abs((before[id] ?? 0) - (target[id] ?? 0)),0);
      const cost = capital * turnover * feeBps / 10000;
      const invested = Object.values(target).reduce((s,w) => s+w,0);
      const gross = universe.reduce((s,id) => s+(target[id]??0)*to.prices[id]/from.prices[id],Math.max(0,1-invested));
      const end = (capital-cost)*gross;
      const weights = Object.fromEntries(universe.map(id => [id,(target[id]??0)*to.prices[id]/from.prices[id]/gross]));
      return { end, weights, cost, turnover };
    };
    const strategy = advance(wealth,previousWeights,targets), bench = advance(benchmark,previousBench,benchTargets);
    if (![strategy.end, bench.end, strategy.cost, bench.cost].every(Number.isFinite) || strategy.end <= 0 || bench.end <= 0) return null;
    wealth = strategy.end; benchmark = bench.end; previousWeights = strategy.weights; previousBench = bench.weights;
    peak = Math.max(peak, wealth); benchmarkPeak = Math.max(benchmarkPeak, benchmark);
    maxDrawdown = Math.max(maxDrawdown, (1-wealth/peak)*100); benchmarkDrawdown = Math.max(benchmarkDrawdown,(1-benchmark/benchmarkPeak)*100);
    steps.push({ execution: from.date, end: to.date, selected, wealth, benchmark, turnover: strategy.turnover, cost: strategy.cost, benchmarkCost: bench.cost });
  }
  return { steps, returnPct: wealth-100, benchmarkReturnPct: benchmark-100, maxDrawdown, benchmarkDrawdown,
    assumptions: "Fictional total-return index levels; equal-weight qualifying positions, cash earns zero, monthly observations, rebalance at period start, cost per unit bought or sold, no terminal liquidation, no taxes or slippage beyond stated fee. Drawdown sampled at observation dates only. Not a historically validated strategy." };
}
export const SYNTHETIC_BACKTEST: BacktestInput = {
  dataKind: "synthetic", universe: ["demo-a","demo-b","demo-c"], feeBps: 20,
  frames: [
    {date:"2026-07-01",prices:{"demo-a":100,"demo-b":100,"demo-c":100}},
    {date:"2026-08-01",prices:{"demo-a":106,"demo-b":120,"demo-c":95}},
    {date:"2026-09-01",prices:{"demo-a":102,"demo-b":98,"demo-c":96}},
    {date:"2026-10-01",prices:{"demo-a":110,"demo-b":103,"demo-c":85}},
    {date:"2026-11-01",prices:{"demo-a":112,"demo-b":90,"demo-c":93}},
    {date:"2026-12-01",prices:{"demo-a":115,"demo-b":110,"demo-c":98}},
  ],
  signals: [
    {id:"demo-a",availableOn:"2026-06-30",qualifies:true},{id:"demo-b",availableOn:"2026-06-30",qualifies:false},{id:"demo-c",availableOn:"2026-06-30",qualifies:false},
    {id:"demo-b",availableOn:"2026-08-01",qualifies:true},{id:"demo-a",availableOn:"2026-10-01",qualifies:false},{id:"demo-c",availableOn:"2026-10-15",qualifies:true},
  ],
};
