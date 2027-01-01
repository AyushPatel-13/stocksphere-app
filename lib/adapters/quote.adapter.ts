import { AssetQuote } from "../types/quote";
import { finiteNumber, positiveNumber, nonnegativeNumber, sessionChange } from "./marketNumbers";

/**
 * When the market set this price, as ISO — never the time we fetched it.
 * Accepts epoch milliseconds (Upstox last_trade_time), epoch seconds (Twelve
 * Data timestamp), a Date or a date/ISO string. Undefined when unknown, so the
 * page shows no time rather than a misleading "now".
 */
export function marketTime(value: unknown): string | undefined {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : undefined;
  const n = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (typeof n === "number" && Number.isFinite(n) && n > 0) {
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    return d.getUTCFullYear() >= 2000 && d.getUTCFullYear() <= 2100 ? d.toISOString() : undefined;
  }
  if (typeof n === "string" && n.trim()) {
    const t = Date.parse(n);
    return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
  }
  return undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw provider JSON; each field is read and converted below
export function fromYahoo(data: any): AssetQuote {
  const price = finiteNumber(data?.price) ?? NaN;
  return {
    symbol: data.symbol ?? "",
    price,
    ...sessionChange(price, data.previousClose, data.change, data.changePercent),
    open: positiveNumber(data.open),
    high: positiveNumber(data.high),
    low: positiveNumber(data.low),
    volume: nonnegativeNumber(data.volume),
    currency: data.currency,
    lastUpdated: marketTime(data.regularMarketTime),
  };
}

/**
 * Normalize an Alpha Vantage GLOBAL_QUOTE response.
 *
 * Returns null when the response carries no price, rather than a quote of zero.
 *
 * Alpha Vantage answers a symbol it cannot resolve with `{"Global Quote": {}}`
 * — a valid envelope with nothing in it. `Number(quote?.["05. price"] ?? 0)`
 * turned that absence into a perfectly well-formed price of 0, which callers
 * then reported as a real quote for a security nobody could price. Absent and
 * zero are different facts and are kept different here.
 *
 * A price the provider genuinely reports as "0" is still returned as 0; only a
 * missing or unparseable one is null.
 */
export function fromAlphaVantage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw provider JSON; each field is read and converted below
  data: any
): AssetQuote | null {
  const quote = data?.["Global Quote"];

  const price = finiteNumber(quote?.["05. price"]);
  if (price === undefined) return null;
  const reportedChange = finiteNumber(quote?.["09. change"]);
  const previousClose = positiveNumber(quote?.["08. previous close"]) ??
    (reportedChange === undefined ? undefined : positiveNumber(price - reportedChange));
  return {
    symbol: quote?.["01. symbol"] ?? "",
    price,
    ...sessionChange(price, previousClose, reportedChange, quote?.["10. change percent"]),
    open: positiveNumber(quote?.["02. open"]),
    high: positiveNumber(quote?.["03. high"]),
    low: positiveNumber(quote?.["04. low"]),
    volume: nonnegativeNumber(quote?.["06. volume"]),
    lastUpdated: marketTime(quote?.["07. latest trading day"]),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw provider JSON; each field is read and converted below
export function fromTwelveData(data: any): AssetQuote {
  const price = finiteNumber(data?.close) ?? NaN;
  return {
    symbol: data.symbol ?? "",
    price,
    ...sessionChange(price, data.previous_close, data.change, data.percent_change),
    open: positiveNumber(data.open),
    high: positiveNumber(data.high),
    low: positiveNumber(data.low),
    volume: nonnegativeNumber(data.volume),
    currency: data.currency,
    lastUpdated: marketTime(data.timestamp),
  };
}

export function fromUpstox(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw provider JSON; each field is read and converted below
  data: any,
  instrumentKey: string
): AssetQuote {
  const quotes = data?.data;

  const responseKey = Object.keys(quotes ?? {}).find(
    (key) =>
      quotes[key]?.instrument_token === instrumentKey
  );

  const quote = responseKey
    ? quotes[responseKey]
    : undefined;

  if (!quote) {
    throw new Error(
      `Upstox quote not found for ${instrumentKey}`
    );
  }

  // Absent and zero are different facts, here as in fromAlphaVantage(): a
  // provider reporting a price of 0 has answered, but a response carrying no
  // last_price has not. Defaulting it to 0 put a ₹0.00 price on the stock page
  // and a ₹0 price in front of the Agent's price tool.
  //
  // This throws for the same reason the missing entry above does — that is the
  // signal this function already documents, and every caller already handles it:
  // getIndianMarketQuote() returns null, the bulk path drops the quote, and
  // classifyUpstoxPrice() reports "failure".
  const price = finiteNumber(quote.last_price);
  if (price === undefined) throw new Error(`Upstox quote has no usable last_price for ${instrumentKey}`);
  const reportedChange = finiteNumber(quote.net_change);
  const previousClose = positiveNumber(quote.prev_close_price) ??
    (reportedChange === undefined ? undefined : positiveNumber(price - reportedChange));
  return {
    symbol: quote.symbol ?? "",
    price,
    ...sessionChange(price, previousClose, reportedChange),
    open: positiveNumber(quote.ohlc?.open),
    high: positiveNumber(quote.ohlc?.high),
    low: positiveNumber(quote.ohlc?.low),
    volume: nonnegativeNumber(quote.volume),
    currency: "INR",
    lastUpdated: marketTime(quote.last_trade_time),
  };
}