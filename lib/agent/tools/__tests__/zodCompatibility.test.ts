import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_TOOLS } from "../index";

// Exercise the production schemas, not independent copies. No tool is executed,
// so these cases need neither provider credentials nor market/AI requests.
const cases: Record<string, { valid: unknown; expected: unknown; invalid: unknown[] }> = {
  resolve_symbol: { valid: { query: " TCS ", ignored: 1 }, expected: { query: "TCS" }, invalid: [{ query: " " }, { query: 1 }] },
  get_company: { valid: { symbol: " TCS.NS " }, expected: { symbol: "TCS.NS" }, invalid: [{}, { symbol: "x".repeat(21) }] },
  get_price: { valid: { symbol: " AAPL " }, expected: { symbol: "AAPL" }, invalid: [{ symbol: "" }, { symbol: null }] },
  get_financials: { valid: { symbol: "TSLA" }, expected: { symbol: "TSLA" }, invalid: [{ symbol: 1 }] },
  get_statements: { valid: { symbol: "MSFT" }, expected: { symbol: "MSFT" }, invalid: [{ symbol: " " }] },
  get_news: { valid: { symbol: "AAPL", limit: 10 }, expected: { symbol: "AAPL", limit: 10 }, invalid: [{ symbol: "AAPL", limit: 11 }, { symbol: "AAPL", limit: 1.5 }] },
  get_historical: { valid: { symbol: "TCS.NS" }, expected: { symbol: "TCS.NS" }, invalid: [{ symbol: "TCS.NS", range: "invalid-range" }] },
  get_market_movers: { valid: {}, expected: {}, invalid: [{ limit: 0 }, { limit: 11 }, { limit: "3" }] },
  calculate: { valid: { operation: "sum", values: [1, 2], decimals: 2 }, expected: { operation: "sum", values: [1, 2], decimals: 2 }, invalid: [{ operation: "sum", values: [] }, { operation: "sum", values: [Infinity] }, { operation: "sum", values: Array(501).fill(1) }, { operation: "sum", values: [1], decimals: 9 }] },
  run_screen: { valid: { screen: "gainers", market: "india" }, expected: { screen: "gainers", market: "india" }, invalid: [{ screen: "gainers", market: "mars" }, { screen: "gainers", limit: 21 }] },
  get_performance: { valid: { stocks: [" TCS ", "INFY"], period: "1y" }, expected: { stocks: ["TCS", "INFY"], period: "1y" }, invalid: [{ stocks: [], period: "1y" }, { stocks: Array(6).fill("TCS"), period: "1y" }, { stocks: ["TCS"], period: "forever" }] },
  get_earnings_calendar: { valid: { symbols: [" AAPL "], days: 30 }, expected: { symbols: ["AAPL"], days: 30 }, invalid: [{ days: 31 }, { symbols: Array(11).fill("AAPL") }] },
  get_market_quotes: { valid: { kind: "crypto", currency: "USD" }, expected: { kind: "crypto", currency: "USD" }, invalid: [{ kind: "invalid" }, { kind: "crypto", currency: "EUR" }, { kind: "indices", symbols: Array(11).fill("x") }] },
  get_ipos: { valid: { section: "open", name: " Test " }, expected: { section: "open", name: "Test" }, invalid: [{ section: "invalid" }, { board: "invalid" }] },
  get_app_help: { valid: {}, expected: {}, invalid: [{ topic: "unknown-topic" }] },
  get_market_term: { valid: { term: " PE " }, expected: { term: "PE" }, invalid: [{ term: " " }, { term: "x".repeat(81) }] },
  get_fo_ban_list: { valid: { ignored: true }, expected: {}, invalid: [null, [], "wrong"] },
};

test("every registered AI tool has Zod compatibility fixtures", () => {
  assert.deepEqual(AGENT_TOOLS.map(tool => tool.name).sort(), Object.keys(cases).sort());
});

for (const tool of AGENT_TOOLS) {
  const fixture = cases[tool.name];
  if (!fixture) continue;
  test(`Zod compatibility: ${tool.name}`, () => {
    assert.deepEqual(tool.argsSchema.parse(fixture.valid), fixture.expected);
    for (const input of fixture.invalid) {
      const result = tool.argsSchema.safeParse(input);
      assert.equal(result.success, false);
      if (!result.success) assert.ok(result.error.issues.length > 0);
    }
  });
}
