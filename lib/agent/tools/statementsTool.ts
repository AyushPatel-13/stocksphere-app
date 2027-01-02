import { z } from "zod";
import { getYahooStatements } from "@/lib/apis/yahooStatements";
import { resolveAsset } from "@/lib/services/history";
import { failResult, okResult, type ToolDefinition } from "../types";
import { financialQualityPreviewEnabled } from "./financialQuality";
import { summariseStatements } from "./statementSummary";

const SOURCE = "Yahoo Finance reported financial statements (growth and margin calculated by StockSphere)";
const argsSchema = z.object({ symbol: z.string().trim().min(1).max(20) });
type Args = z.infer<typeof argsSchema>;
type Summary = NonNullable<ReturnType<typeof summariseStatements>>;

export const statementsTool: ToolDefinition<Args, Summary> = {
  name: "get_statements",
  description: "Latest reported fiscal year and quarter: revenue, profit, cash, debt, operating/free cash flow, net margin and year-over-year growth when comparable. Amounts are unscaled in the reporting currency; do not assume the quote currency. Missing fields are unavailable; use fiscalEnd, never fetch time, for the reporting period.",
  parameters: { type: "object", properties: { symbol: { type: "string", description: "Resolved stock ticker, e.g. TCS.NS or AAPL" } }, required: ["symbol"] },
  argsSchema,
  async execute({ symbol }) {
    try {
      const yahoo = resolveAsset("stock", symbol)?.yahoo;
      const data = yahoo ? summariseStatements(await getYahooStatements(yahoo), financialQualityPreviewEnabled() ? Date.now() : undefined) : null;
      return data ? okResult(data, SOURCE) : failResult(SOURCE);
    } catch {
      return failResult(SOURCE);
    }
  },
};
