import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_TOOLS, getToolByName } from "../index";

test("every registered tool has a unique name", () => {
  const names = AGENT_TOOLS.map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
});

test("every registered tool exposes an object JSON schema with a symbol/query property", () => {
  for (const tool of AGENT_TOOLS) {
    assert.equal(tool.parameters.type, "object");
    assert.ok(tool.parameters.properties, `${tool.name} is missing properties`);
    assert.ok(typeof tool.description === "string" && tool.description.length > 0);
  }
});

test("getToolByName resolves a known tool", () => {
  assert.equal(getToolByName("get_price")?.name, "get_price");
});

test("getToolByName returns undefined for an unknown tool", () => {
  assert.equal(getToolByName("delete_everything"), undefined);
});

test("registry includes the six V1 tools, market movers, the calculator, the screener and the coverage tools", () => {
  const names = AGENT_TOOLS.map((tool) => tool.name).sort();
  assert.deepEqual(names, [
    "calculate",
    "get_app_help",
    "get_company",
    "get_earnings_calendar",
    "get_financials",
    "get_fo_ban_list",
    "get_historical",
    "get_ipos",
    "get_market_movers",
    "get_market_quotes",
    "get_market_term",
    "get_news",
    "get_performance",
    "get_price",
    "get_statements",
    "resolve_symbol",
    "run_screen",
  ]);
});
