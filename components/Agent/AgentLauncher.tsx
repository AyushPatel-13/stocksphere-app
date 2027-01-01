"use client";

/**
 * The Agent's entry point on the Stock Page.
 *
 * Deliberately a single compact card that sits in the page's existing card
 * language — same #111 surface, same 1px #222 border, same rounded corners as
 * the stat tiles around it — with a green wash to mark it as the AI feature.
 * It adds one element to the page and displaces nothing.
 */
export default function AgentLauncher({
  symbol,
  companyName,
  onOpen,
  compact = false,
}: {
  symbol: string;
  companyName?: string;
  onOpen: () => void;
  compact?: boolean;
}) {
  const subject = companyName ? `${companyName} (${symbol})` : symbol;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ask StockSphere AI about ${symbol}`}
      className={`group flex w-full items-center gap-4 rounded-[16px] border border-emerald-400/20 bg-gradient-to-r from-[#101416] to-[#12251f] p-5 text-left transition hover:border-green-500/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500/30 ${compact ? "" : "mt-[30px]"}`}
    >
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-green-500/30 bg-green-500/10 text-[18px] text-green-400 transition group-hover:bg-green-500/15"
      >
        ✦
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">
          Ask StockSphere <span className="text-green-500">AI</span>
        </span>

        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#888]">
          {/* One bound string, not JSX text around an expression: a JSX text
              node that starts with a space loses it, which rendered this copy
              as "(RELIANCE)— price". */}
          {`Get a grounded read on ${subject} — price, news, financials or a summary. Every figure comes from StockSphere's own data.`}
        </span>
      </span>

      <span className={`shrink-0 items-center gap-2 text-emerald-300 ${compact ? "flex" : "hidden sm:flex"}`}>
        {!compact && `Ask about ${symbol}`}
        <span aria-hidden="true">→</span>
      </span>
    </button>
  );
}
