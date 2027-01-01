import { rangePosition } from "@/lib/charts/window";
import { formatValue } from "@/lib/charts/format";

export default function TradingRange({ label, low, high, price, currency }: {
  label: string;
  low: number | null | undefined;
  high: number | null | undefined;
  price: number | null | undefined;
  currency: string | null;
}) {
  const valid = typeof low === "number" && typeof high === "number" && Number.isFinite(low) && Number.isFinite(high) && high >= low;
  const position = rangePosition(price, low, high);
  const fmt = (value: number | null | undefined) => formatValue(value, "currency", currency);
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-[#101416] p-4">
      <h3 className="text-sm font-medium text-gray-200">{label}</h3>
      {valid ? (
        <>
          <div className="mt-3 flex justify-between gap-2 text-sm font-semibold tabular-nums">
            <span>{fmt(low)}</span><span>{fmt(high)}</span>
          </div>
          <div className="relative mx-1 my-3 h-1.5 rounded-full bg-[#33413e]" aria-hidden="true">
            {position !== null && <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#101416] bg-emerald-300" style={{ left: position + "%" }} />}
          </div>
          <p className="text-xs text-gray-400">{position === null ? "Low and high reported · quote position unavailable" : "Latest quote within the reported range"}</p>
        </>
      ) : <p className="mt-3 text-sm text-gray-400">Range unavailable</p>}
    </div>
  );
}
