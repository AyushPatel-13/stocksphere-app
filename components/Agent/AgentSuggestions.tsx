"use client";

/**
 * Starting points for an empty conversation.
 *
 * These are prompts only — no prices, no figures, no company facts. Anything
 * resembling an answer would be a hardcoded number the agent never retrieved,
 * which is exactly what the panel exists to avoid; the answers come from the
 * agent, or the panel says they are unavailable.
 */
function suggestionsFor(symbol: string | null): string[] {
  // The first few start research workflows on the server (a sourced report,
  // a move explanation, a comparison, a portfolio review).
  if (!symbol) {
    return [
      "Research Reliance Industries",
      "Show reported financial statements for TCS",
      "Why did TCS move?",
      "Compare TCS and Infosys",
      "What were the 1-year return and maximum drawdown for TCS?",
      "Debate the bull and bear case for HDFC Bank",
      "Analyze my portfolio",
      "Explain the P/E ratio with an example",
    ];
  }

  return [
    `Research ${symbol}`,
    `Why did ${symbol} move?`,
    `Debate the bull and bear case for ${symbol}`,
    `What's the current price of ${symbol}?`,
    `${symbol} recent news`,
    `Show reported financial statements for ${symbol}`,
    `What were the 1-year return and maximum drawdown for ${symbol}?`,
  ];
}

export default function AgentSuggestions({
  symbol,
  onSelect,
  disabled,
  workspace = false,
}: {
  symbol: string | null;
  onSelect: (question: string) => void;
  disabled?: boolean;
  workspace?: boolean;
}) {
  const suggestions = suggestionsFor(symbol);

  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
        {symbol ? `About ${symbol}` : "Try asking"}
      </p>

      <div className={workspace ? "grid gap-2 sm:grid-cols-2" : "space-y-1.5"}>
        {suggestions.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(question)}
            className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[#222] bg-[#141414] px-3.5 py-2.5 text-left text-sm text-gray-200 transition hover:border-green-500/40 hover:bg-green-500/[0.07] hover:text-white focus:outline-none focus-visible:border-green-500/60 focus-visible:ring-2 focus-visible:ring-green-500/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="min-w-0 break-words leading-5">{question}</span>
            <span
              aria-hidden="true"
              className="shrink-0 text-green-400 transition group-hover:translate-x-0.5 group-hover:text-green-400"
            >
              →
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
