import { test } from "node:test";
import assert from "node:assert/strict";
import { researchPrompt } from "../researchPrompt";

test("guided research routes to existing questions, without hardcoded stock selection", () => {
  assert.equal(researchPrompt("research", " TCS "), "Research TCS");
  assert.equal(researchPrompt("statements", "AAPL"), "Show reported financial statements for AAPL");
  assert.equal(researchPrompt("compare", "TCS", "Infosys"), "Compare TCS and Infosys");
  assert.equal(researchPrompt("debate", "RELIANCE"), "Debate the bull and bear case for RELIANCE");
  assert.equal(researchPrompt("move", "NVDA"), "Why did NVDA move?");
  assert.equal(researchPrompt("portfolio", ""), "Analyze my portfolio");
});

test("blank, oversized and duplicate subjects do not submit requests", () => {
  assert.equal(researchPrompt("research", " "), null);
  assert.equal(researchPrompt("research", "X".repeat(61)), null);
  assert.equal(researchPrompt("compare", "TCS", " tcs "), null);
  assert.equal(researchPrompt("compare", "TCS", ""), null);
  assert.equal(researchPrompt("debate", "TCS\nINFY"), null);
});

test("watchlist briefing requires no typed company", () => {
  assert.equal(researchPrompt("watchlist", ""), "Brief me on my watchlist");
});
