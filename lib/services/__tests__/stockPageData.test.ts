import { test } from "node:test";
import assert from "node:assert/strict";
import { startStockPageData } from "../stockPageData";
import { resolveAsset, type History } from "../history";
import type { StockPrice } from "../../types/price";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
const quote: StockPrice = { price: 100, change: 1, changePercent: 1, open: 99, high: 101, low: 98, previousClose: 99, volume: 10, currency: "INR" };
const deps = {
  resolveAsset,
  getPrice: async (): Promise<StockPrice | null> => quote,
  getCompany: async () => null,
  getNews: async () => [],
  getFinancials: async () => null,
  getHistory: async (): Promise<History | null> => null,
  getYahooFundamentals: async () => null,
  getYahooDividends: async () => null,
};

test("stock quote and chart can render while slow secondary data is still pending", async () => {
  const history = deferred<History | null>();
  const financials = deferred<null>();
  const dividends = deferred<null>();
  const news = deferred<[]>();
  const started: string[] = [];
  const data = startStockPageData("TCS.NS", {
    ...deps,
    getHistory: () => { started.push("history"); return history.promise; },
    getFinancials: () => { started.push("financials"); return financials.promise; },
    getYahooDividends: () => { started.push("dividends"); return dividends.promise; },
    getNews: () => { started.push("news"); return news.promise; },
  });
  assert.deepEqual(started, ["news", "financials", "history", "dividends"]);
  const primary = await data.primary;
  assert.equal(primary.quote, quote);
  assert.equal(primary.found, true);
  history.resolve(null); financials.resolve(null); dividends.resolve(null); news.resolve([]);
  await Promise.all([data.yearHistory, data.financials, data.dividends, data.news]);
});

test("a missing quote and profile must still wait for history before rejecting a listing", async () => {
  const history = deferred<History | null>();
  const data = startStockPageData("UNKNOWN", { ...deps, getPrice: async () => null, getHistory: () => history.promise });
  let settled = false;
  void data.primary.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  history.resolve(null);
  assert.equal((await data.primary).found, false);
});

test("provider rejections cannot tear down unrelated stock sections", async () => {
  const fail = async (): Promise<never> => { throw new Error("provider failure"); };
  const data = startStockPageData("TCS.NS", { ...deps, getNews: fail, getFinancials: fail, getYahooDividends: fail, getYahooFundamentals: fail, getHistory: fail });
  assert.equal((await data.primary).found, true);
  assert.deepEqual(await Promise.all([data.news, data.financials, data.dividends, data.fundamentals, data.yearHistory]), [null, null, null, null, null]);
});
