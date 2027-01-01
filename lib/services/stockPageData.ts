import { getPrice } from "./price";
import { getCompany } from "./company";
import { getNews } from "./news";
import { getFinancials } from "./financials";
import { getHistory, resolveAsset } from "./history";
import { getYahooFundamentals, getYahooDividends } from "../apis/yahooFundamentals";

const defaults = {
  getPrice, getCompany, getNews, getFinancials, getHistory,
  getYahooFundamentals, getYahooDividends, resolveAsset,
};

/** Start independent work together, but don't put secondary research on the
 * quote/chart's critical path. All promises settle even if a provider throws,
 * including when the requested listing turns out to be unavailable. */
export function startStockPageData(symbol: string, deps: typeof defaults = defaults) {
  const asset = deps.resolveAsset("stock", symbol);
  const quote = deps.getPrice(symbol).catch(() => null);
  const company = deps.getCompany(symbol).catch(() => null);
  const news = deps.getNews(symbol).catch(() => null);
  const financials = deps.getFinancials(symbol).catch(() => null);
  const yearHistory = asset ? deps.getHistory(asset, "1y").catch(() => null) : Promise.resolve(null);
  const fundamentals = asset ? deps.getYahooFundamentals(asset.yahoo).catch(() => null) : Promise.resolve(null);
  const dividends = asset ? deps.getYahooDividends(asset.yahoo).catch(() => null) : Promise.resolve(null);

  return {
    asset, news, financials, yearHistory, fundamentals, dividends,
    // History is only required to establish that a listing exists if neither
    // its quote nor its company profile could be retrieved.
    primary: Promise.all([quote, company]).then(async ([quote, company]) => ({
      quote, company, found: Boolean(quote || company || await yearHistory),
    })),
  };
}
export type StockPageData = ReturnType<typeof startStockPageData>;
