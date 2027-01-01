import { test } from "node:test";
import assert from "node:assert/strict";
import { followGroups, listingKey, matchesFollowedHeadline, portfolioExposure } from "../personalization";
import { toHoldingView, type HoldingView } from "../../client/holdings";
import { buildWatchtower, type WatchtowerInput } from "../watchtower";

const position = (symbol: string, qty: number, price: number | null, currency: string): HoldingView =>
  toHoldingView({ id: symbol, symbol, quantity: qty, buy_price: 10 },
    price === null ? null : { price, currency, volume: null, change: null, changePercent: null });

test("canonical listing keys merge alias spellings without collapsing NSE and BSE", () => {
  assert.equal(listingKey("tcs"), "TCS.NS");
  assert.equal(listingKey("TCS.NS"), "TCS.NS");
  assert.equal(listingKey("TCS.BSE"), "TCS.BO");
  assert.equal(listingKey("tcs.bo"), "TCS.BO");
  assert.equal(listingKey("BRK.B"), "BRK.B");
  assert.equal(listingKey("AAPL=bad"), null);
});

test("India and US feeds cannot match a same-named ticker from the other market", () => {
  const groups = followGroups(["INFY.NS", "TCS.BO", "AAPL", "BRK.B"]);
  assert.equal(matchesFollowedHeadline("india", ["INFY"], groups), true);
  assert.equal(matchesFollowedHeadline("india", ["TCS.NS"], groups), true);
  assert.equal(matchesFollowedHeadline("us", ["INFY"], groups), false);
  assert.equal(matchesFollowedHeadline("us", ["TCS"], groups), false);
  assert.equal(matchesFollowedHeadline("india", ["AAPL"], groups), false);
  assert.equal(matchesFollowedHeadline("us", ["BRK.B"], groups), true);
  assert.equal(matchesFollowedHeadline("us", [], groups), false);
  assert.deepEqual([...groups.nseListings], ["INFY"]);
  assert.deepEqual([...groups.usListings], ["AAPL", "BRK.B"]);
});

test("market-value exposure merges lots, separates exchanges and never totals USD with INR", () => {
  const result = portfolioExposure([
    position("TCS", 2, 100, "INR"),
    position("TCS.NS", 1, 100, "INR"),
    position("TCS.BSE", 1, 100, "INR"),
    position("AAPL", 3, 10, "USD"),
    position("MSFT", 1, 10, "USD"),
  ]);
  assert.equal(result.priced, 5);
  assert.equal(result.unavailable, 0);
  assert.deepEqual(result.groups.map(g => [g.currency, g.total]), [["INR", 400], ["USD", 40]]);
  assert.deepEqual(result.groups[0].positions, [
    { symbol: "TCS.NS", value: 300, share: 75 },
    { symbol: "TCS.BO", value: 100, share: 25 },
  ]);
  assert.equal(result.groups[1].positions[0].share, 75);
});

test("unpriced, malformed and wrong-currency holdings are excluded and counted", () => {
  const result = portfolioExposure([
    position("TCS", 1, 100, "INR"),
    position("INFY", 1, null, "INR"),
    position("TCS.BO", 1, 100, "USD"),
    position("AAPL", -1, 100, "USD"),
    position("MSFT", 1, NaN, "USD"),
    position("TSLA", 1, 100, "EUR"),
  ]);
  assert.equal(result.totalRows, 6);
  assert.equal(result.priced, 1);
  assert.equal(result.unavailable, 5);
  assert.deepEqual(result.groups.map(g => g.total), [100]);
});

test("top-three concentration is based on priced positions, not count or cost basis", () => {
  const result = portfolioExposure(["AAPL", "MSFT", "NVDA", "TSLA"].map((s,i) => position(s, 1, (4-i)*10, "USD")));
  assert.equal(result.groups[0].topThreeShare, 90);
  assert.equal(result.groups[0].positions.reduce((sum, p) => sum+p.share, 0), 100);
  assert.deepEqual(portfolioExposure([]), { groups: [], unavailable: 0, priced: 0, totalRows: 0 });
  assert.equal(portfolioExposure([position("TCS", 1, null, "INR")]).groups.length, 0);
});

test("Watchtower filters before its result cap, so relevant news cannot be crowded out by alerts", () => {
  const now = Date.parse("2027-01-01T00:00:00Z");
  const input: WatchtowerInput = {
    now, baseline: null, quotes: [], earnings: [], ipos: [],
    notifications: Array.from({ length: 15 }, (_, i) => ({
      id: String(i), kind: "price_alert", title: String(i), body: null, link: null, createdAt: new Date(now).toISOString(),
    })),
    news: [{ id: "abc", title: "Tagged article", url: "https://example.com/article", sourceName: "Example", publishedAt: new Date(now).toISOString(), symbols: ["AAPL"] }]
  };
  const money = () => "";
  assert.equal(buildWatchtower(input, money).every(i => i.kind === "alert"), true);
  assert.equal(buildWatchtower(input, money, 12, "news")[0]?.id, "news:abc");
  assert.deepEqual(buildWatchtower(input, money, 12, "move"), []);
});
