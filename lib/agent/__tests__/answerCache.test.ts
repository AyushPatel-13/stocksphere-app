import { test } from "node:test";
import assert from "node:assert/strict";
import { ANSWER_TTL_MS, createAnswerCache, type AnswerCacheInput } from "../answerCache";
import type { AgentResponse } from "@/lib/types/agent";

const base: AnswerCacheInput = { userId: "u1", message: "Research TCS", workflow: null };
const response: AgentResponse = { answer: "example", toolCalls: [], sources: [], warnings: [], conversationId: "old-id" };

test("cache preserves comparison operators, minus signs, currency and exact casing", () => {
  const cache = createAnswerCache();
  for (const [first, second] of [
    ["P/E < 15", "P/E > 15"],
    ["Calculate -5% return", "Calculate 5% return"],
    ["Price ₹100", "Price $100"],
    ["Symbol ABC", "Symbol abc"],
    ["P/E <= 15", "P/E >= 15"],
  ]) {
    cache.set({ ...base, message: first }, response);
    assert.equal(cache.get({ ...base, message: second }), null);
    assert.equal(cache.get({ ...base, message: first }), response);
  }
});

test("cache is isolated by verified account, workflow type, targets and comparison order", () => {
  const cache = createAnswerCache();
  const research: AnswerCacheInput = { ...base, workflow: { type: "research", query: "TCS" } };
  cache.set(research, response);
  assert.equal(cache.get(research), response);
  assert.equal(cache.get({ ...research, userId: "u2" }), null);
  assert.equal(cache.get({ ...research, workflow: { type: "research", query: "INFY" } }), null);
  assert.equal(cache.get({ ...research, workflow: { type: "debate", query: "TCS" } }), null);
  assert.equal(cache.get(base), null);
  const compare: AnswerCacheInput = { ...base, workflow: { type: "compare", queries: ["TCS", "INFY"] } };
  cache.set(compare, response);
  assert.equal(cache.get(compare), response);
  assert.equal(cache.get({ ...compare, workflow: { type: "compare", queries: ["INFY", "TCS"] } }), null);
});

test("cache never stores portfolio, consent, warnings or empty answers", () => {
  const cache = createAnswerCache();
  const portfolio: AnswerCacheInput = { ...base, workflow: { type: "portfolio" } };
  cache.set(portfolio, response);
  assert.equal(cache.get(portfolio), null);
  for (const invalid of [
    { ...response, needsConsent: "portfolio" as const },
    { ...response, warnings: ["Missing data"] },
    { ...response, answer: " " },
  ]) {
    cache.set(base, invalid);
    assert.equal(cache.get(base), null);
  }
});

test("a same-member exact repeat is cached only within the TTL", () => {
  let now = 100;
  const cache = createAnswerCache(() => now);
  cache.set(base, response);
  assert.equal(cache.get({ ...base, message: "  Research TCS  " }), response);
  now += ANSWER_TTL_MS - 1;
  assert.equal(cache.get(base), response);
  now += 1;
  assert.equal(cache.get(base), null);
});

test("watchlist and private responses bypass answer cache", () => {
  const cache = createAnswerCache();
  const watchlist: AnswerCacheInput = {...base, workflow:{type:"watchlist"}};
  cache.set(watchlist, response);
  assert.equal(cache.get(watchlist), null);
  cache.set(base, {...response, personalContext:"watchlist"});
  assert.equal(cache.get(base), null);
});
