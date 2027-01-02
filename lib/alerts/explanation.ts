import type { AlertAssetType, AlertCondition } from "./rules";
import { isValidSymbol } from "../validation/symbol";

export type AlertEventEvidence = {
  price: number | null; value: number | null; currency: string | null;
  source: string; quoteTime: string | null; firedAt: string;
};
const finite = (value: number | null): value is number => typeof value === "number" && Number.isFinite(value);
const validDate = (value: string | null) => value !== null && Number.isFinite(Date.parse(value));

/** Only recorded facts, never a reconstruction from the currently edited threshold. */
export function evidenceSummary(condition: AlertCondition, event: AlertEventEvidence): { observed: string | null; matched: string | null; source: string; quoteTime: string | null } {
  const observed = finite(event.price) && event.price > 0
    ? `${event.price.toLocaleString("en-IN", { maximumFractionDigits: 8 })}${event.currency && /^[A-Z]{3}$/.test(event.currency) ? " " + event.currency : ""}` : null;
  const matched = ["day_up", "day_down", "move_pct"].includes(condition) && finite(event.value)
    ? `${event.value.toLocaleString("en-IN", { maximumFractionDigits: 4 })}%` : null;
  return { observed, matched, source: event.source || "Source unavailable", quoteTime: validDate(event.quoteTime) ? new Date(event.quoteTime!).toISOString() : null };
}

/** Explicit research hand-off. Only a public symbol and public observation date
 * enter the prompt; no threshold, alert ID, note, position or account data.
 */
export function publicAlertQuestion(assetType: AlertAssetType, symbol: string, event: AlertEventEvidence): string | null {
  if (assetType !== "stock" || !isValidSymbol(symbol) || !validDate(event.quoteTime)) return null;
  const day = new Date(event.quoteTime!).toISOString().slice(0, 10);
  return `Research public market context for ${symbol.toUpperCase()} around ${day} UTC. Use dated, verified news and market data; distinguish possible explanations from proven cause. If historical evidence is unavailable, say so. Do not infer the reason from current prices or give trading advice.`;
}
