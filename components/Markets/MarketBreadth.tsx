import type { MarketMoversSummary } from "@/lib/services/marketMovers";

/** Display coverage before interpreting a ranking from a partial basket. */
export default function MarketBreadth({ summary }: { summary: Pick<MarketMoversSummary, "expectedStocks" | "reportedStocks" | "advancing" | "declining" | "unchanged"> }) {
  const { expectedStocks, reportedStocks, advancing, declining, unchanged } = summary;
  // A CDN can briefly serve the old payload during a rolling deployment.
  if (!Number.isInteger(expectedStocks) || expectedStocks <= 0 ||
      !Number.isInteger(reportedStocks) || reportedStocks <= 0 ||
      reportedStocks > expectedStocks ||
      ![advancing, declining, unchanged].every(n => Number.isInteger(n) && n >= 0) ||
      advancing + declining + unchanged !== reportedStocks) return null;

  const missing = expectedStocks - reportedStocks;
  const segments = [
    { label: "Advancing", value: advancing, bar: "bg-green-400", text: "text-green-300" },
    { label: "Declining", value: declining, bar: "bg-red-400", text: "text-red-300" },
    { label: "Unchanged", value: unchanged, bar: "bg-gray-400", text: "text-gray-300" },
    { label: "Not reported", value: missing, bar: "bg-gray-700", text: "text-gray-400" },
  ];
  const direction = advancing > declining ? "More advancing" :
    declining > advancing ? "More declining" : "Balanced";

  return (
    <section aria-label="Nifty 50 market breadth" className="mb-4 rounded-2xl border border-[#222] bg-[#111] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-200">Nifty 50 breadth</h3>
          <p className="mt-1 text-lg font-semibold">{direction}</p>
          <p className="text-xs text-gray-400">Among stocks with reported session changes</p>
        </div>
        <p className={`text-xs font-medium tabular-nums ${missing ? "text-amber-300" : "text-gray-300"}`}>
          {reportedStocks} / {expectedStocks} tracked stocks reporting
        </p>
      </div>
      <div aria-hidden="true" className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-gray-800">
        {segments.filter(segment => segment.value > 0).map(segment => (
          <div key={segment.label} className={segment.bar} style={{ width: `${segment.value / expectedStocks * 100}%` }} />
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {segments.map(segment => (
          <div key={segment.label}>
            <dt className="text-xs text-gray-400">{segment.label}</dt>
            <dd className={`mt-1 text-xl font-semibold tabular-nums ${segment.text}`}>{segment.value}</dd>
          </div>
        ))}
      </dl>
      {missing > 0 && <p className="mt-3 text-xs text-amber-200">Partial data: rankings may exclude stocks whose change is unavailable.</p>}
    </section>
  );
}
