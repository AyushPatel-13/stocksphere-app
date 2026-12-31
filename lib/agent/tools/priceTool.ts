import { z } from "zod";
import { getMarketQuote } from "@/lib/providers/market.provider";
import { AssetQuote } from "@/lib/types/quote";
import { ToolDefinition, okResult, failResult } from "../types";

// getMarketQuote() is StockSphere's universal quote path: it routes Indian
// symbols (.NS/.BSE) to Upstox and everything else through the
// TwelveData -> AlphaVantage -> Yahoo fallback chain, but it does not
// surface which of those actually answered. This label stays generic
// rather than claiming a specific provider.
const SOURCE = "StockSphere Market Quote Service";

const argsSchema = z.object({
  symbol: z.string().trim().min(1).max(20),
});

export type PriceToolArgs = z.infer<typeof argsSchema>;

// Exported for direct unit testing of the validity rule without needing to
// mock the network-backed getMarketQuote() service.
export function isValidPrice(quote: AssetQuote | null | undefined): quote is AssetQuote {
  return !!quote && typeof quote.price === "number" && Number.isFinite(quote.price) && quote.price > 0;
}

export const priceTool: ToolDefinition<PriceToolArgs, AssetQuote> = {
  name: "get_price",
  description:
    "Latest quote for one stock ticker (Indian .NS via Upstox, or US/global): price, change, change %, open, high, low, previous close, volume, currency, provider and the provider's timestamp when available. Never imply live pricing without checking the timestamp.",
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
      const quote = await getMarketQuote(symbol);
      if (!isValidPrice(quote)) {
        return failResult(SOURCE);
      }
      return okResult(quote, quote.source ?? SOURCE);
    } catch {
      return failResult(SOURCE);
    }
  },
};
