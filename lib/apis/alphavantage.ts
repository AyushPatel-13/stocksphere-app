import { fetchWithDeadline } from "../utils/fetchDeadline";
import { takeSharedProviderSlot } from "../utils/sharedProviderBudget";

import { createWindowLimiter } from "@/lib/utils/rateLimit";

const API_KEY = process.env.ALPHA_VANTAGE_API_KEY;

/**
 * The free plan allows 25 requests a day. One is kept in reserve, and a call
 * over budget is never sent: it answers with Alpha Vantage's own "Information"
 * envelope, which callers already treat as "the service declined".
 */
export const alphaVantageBudget = createWindowLimiter({ limit: 24, windowMs: 24 * 60 * 60_000 });

const OVER_BUDGET = { Information: "StockSphere's Alpha Vantage budget for today is used up." } as const;

export async function getStockQuote(symbol: string) {
  if (!alphaVantageBudget.take() || !(await takeSharedProviderSlot("alpha_vantage"))) return OVER_BUDGET;

  try {
    const response = await fetchWithDeadline(
      `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(
        symbol
      )}&apikey=${API_KEY}`,
      {
        cache: "no-store",
      }
    );

    const data = await response.json();


    return data;
  } catch (error) {
    console.error(`Alpha Vantage request failed [${symbol}]`, error instanceof Error ? error.name : "unknown");

    return null;
  }
}

export async function getCompanyOverview(symbol: string) {
  if (!alphaVantageBudget.take() || !(await takeSharedProviderSlot("alpha_vantage"))) return OVER_BUDGET;

  try {
    const response = await fetchWithDeadline(
      `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(
        symbol
      )}&apikey=${API_KEY}`,
      {
        cache: "no-store",
      }
    );

    const data = await response.json();


    return data;
  } catch (error) {
    console.error(`Alpha Overview request failed [${symbol}]`, error instanceof Error ? error.name : "unknown");

    return null;
  }
}