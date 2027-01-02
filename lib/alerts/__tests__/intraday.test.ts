import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIntradayFixtures, runIntradayShadow, INTRADAY_MAX_INSTRUMENTS } from "../intraday";
import { handleIntradayShadow } from "../intradayRoute";
import { instrumentKey, type AlertInstrument, type PricedQuote } from "../quotes";
import { POST } from "../../../app/api/alerts/intraday/route";

const NOW = Date.parse("2026-10-26T08:35:00Z"); // NSE open, US pre-open
const MIN = 60_000;
const basic = { assetType: "stock", symbol: "TCS", condition: "above", threshold: 100 };
const fixtures = (rules: unknown[], now = NOW) => {
  const parsed = parseIntradayFixtures({ rules }, now);
  assert.ok(parsed);
  return parsed;
};
const quote = (price = 101, at = NOW - MIN, changePercent: number | null = 3): PricedQuote =>
  ({ price, quoteTime: at, changePercent, currency: "INR", source: "Upstox" });
const source = (items: AlertInstrument[], value = quote()) => new Map(items.map(i => [instrumentKey(i), value]));

test("staging fixture parser accepts only bounded synthetic rules and valid times", () => {
  assert.equal(fixtures([basic])[0].createdAt, NOW - 24 * 60 * MIN);
  for (const rule of [
    { ...basic, userId: "private" }, { ...basic, note: "private" },
    { ...basic, threshold: "100" }, { ...basic, threshold: Infinity },
    { ...basic, condition: "move_pct", threshold: 5 },
    { ...basic, createdAt: NOW + 1 }, { ...basic, lastCheckedAt: 1 },
    { ...basic, repeatMode: "invalid" }, { ...basic, symbol: "<script>" },
  ]) assert.equal(parseIntradayFixtures({ rules: [rule] }, NOW), null);
  assert.equal(parseIntradayFixtures({ rules: [] }, NOW), null);
  assert.equal(parseIntradayFixtures({ rules: Array(101).fill(basic) }, NOW), null);
  assert.equal(parseIntradayFixtures({ rules: [basic], customerId: "private" }, NOW), null);
});

test("one batched fetch for distinct live instruments; daily and closed rules are deferred", async () => {
  let calls = 0;
  const report = await runIntradayShadow(fixtures([
    basic, { ...basic, condition: "below", threshold: 110 },
    { ...basic, symbol: "AAPL" },
    { ...basic, condition: "high_52w", threshold: null },
    { ...basic, assetType: "ipo", symbol: "IPO1", condition: "ipo_open", threshold: null },
  ]), async (items) => {
    calls++;
    assert.deepEqual(items, [{ assetType: "stock", symbol: "TCS" }]);
    return source(items);
  }, () => NOW);
  assert.equal(calls, 1);
  assert.deepEqual(report, { rules: 5, instruments: 1, eligible: 2, closed: 1, deferredDaily: 2, deferredBudget: 0, unpriced: 0, stale: 0, unchanged: 0, alreadyFired: 0, evaluated: 2, wouldTrigger: 2, providerFailed: false });
});

test("weekend stock rules never call providers; crypto is eligible", async () => {
  const weekend = Date.parse("2026-10-25T08:35:00Z");
  const noCalls = await runIntradayShadow(fixtures([basic], weekend), async () => { assert.fail("provider called"); }, () => weekend);
  assert.equal(noCalls.closed, 1);
  const crypto = await runIntradayShadow(fixtures([{ ...basic, assetType: "crypto", symbol: "BTC" }], weekend), async items => source(items, quote(101, weekend - MIN)), () => weekend);
  assert.equal(crypto.wouldTrigger, 1);
});

test("US session respects DST, scheduled holidays and off hours", async () => {
  const us = { ...basic, symbol: "AAPL" };
  for (const date of ["2026-07-06T14:00:00Z", "2026-11-02T14:45:00Z"]) {
    const at = Date.parse(date);
    const r = await runIntradayShadow(fixtures([us], at), async items => source(items, quote(101, at - MIN)), () => at);
    assert.equal(r.wouldTrigger, 1);
  }
  const holiday = Date.parse("2026-12-25T15:00:00Z");
  const r = await runIntradayShadow(fixtures([us], holiday), async () => { assert.fail("holiday fetch"); }, () => holiday);
  assert.equal(r.closed, 1);
});

test("instrument budget prioritizes least recently checked and preserves same-symbol rules", async () => {
  const rules = Array.from({ length: 25 }, (_, i) => ({ ...basic, symbol: "S" + i + ".NS", lastCheckedAt: NOW - (i + 1) * MIN }));
  // A duplicate for the highest-priority symbol does not consume the instrument budget.
  const parsed = fixtures([...rules, { ...rules[24], condition: "below", threshold: 110 }]);
  const result = await runIntradayShadow(parsed, async items => {
    assert.equal(items.length, INTRADAY_MAX_INSTRUMENTS);
    assert.equal(items[0].symbol, "S24.NS");
    return source(items);
  }, () => NOW);
  assert.equal(result.deferredBudget, 5);
  assert.equal(result.wouldTrigger, 21);
});

test("stale, future, invalid, unchanged and missing change never trigger", async () => {
  for (const value of [quote(101, NOW - 16 * MIN), quote(101, NOW + 1), quote(Infinity), quote(0)]) {
    const r = await runIntradayShadow(fixtures([basic]), async items => source(items, value), () => NOW);
    assert.equal(r.stale, 1);
    assert.equal(r.wouldTrigger, 0);
  }
  const unchanged = await runIntradayShadow(fixtures([{ ...basic, lastCheckedAt: NOW - MIN }]), async items => source(items), () => NOW);
  assert.equal(unchanged.unchanged, 1);
  const missing = await runIntradayShadow(fixtures([{ ...basic, condition: "day_up", threshold: 2 }]), async items => source(items, quote(101, NOW - MIN, null)), () => NOW);
  assert.equal(missing.unpriced, 1);
  const repeated = await runIntradayShadow(fixtures([{ ...basic, condition: "day_up", threshold: 2, repeatMode: "every_session", lastFiredQuoteTime: NOW - 30 * MIN }]), async items => source(items), () => NOW);
  assert.equal(repeated.alreadyFired, 1);
});

test("quotes received during the request are not misclassified as future", async () => {
  let clock = NOW;
  const r = await runIntradayShadow(fixtures([basic]), async items => {
    clock += 3000;
    return source(items, quote(101, NOW + 1000));
  }, () => clock);
  assert.equal(r.wouldTrigger, 1);
});

test("provider failure produces aggregate diagnostics without fabricated prices", async () => {
  const r = await runIntradayShadow(fixtures([basic]), async () => { throw Error("provider error"); }, () => NOW);
  assert.equal(r.providerFailed, true);
  assert.equal(r.unpriced, 1);
  assert.equal(r.wouldTrigger, 0);
});

const config = { deployment: "preview", enabled: "true", secret: "test-only-secret" };
const req = (body = JSON.stringify({ rules: [basic] }), secret = config.secret) => new Request("https://preview.invalid/api/alerts/intraday", { method: "POST", headers: { authorization: "Bearer " + secret }, body });

test("production and disabled previews fail closed before any provider call", async () => {
  const fail = async () => { assert.fail("provider called"); };
  for (const cfg of [{ ...config, deployment: "production" }, { ...config, deployment: undefined }, { ...config, enabled: "false" }, { ...config, secret: undefined }]) {
    const response = await handleIntradayShadow(req(), cfg, fail, () => NOW);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  assert.equal((await handleIntradayShadow(req(undefined, "wrong"), config, fail, () => NOW)).status, 401);
  assert.equal((await handleIntradayShadow(req("bad JSON"), config, fail, () => NOW)).status, 400);
  assert.equal((await handleIntradayShadow(req(" ".repeat(32_769)), config, fail, () => NOW)).status, 413);
});

test("authorized preview returns counts only, never rule contents or data identifiers", async () => {
  const response = await handleIntradayShadow(req(), config, async items => source(items), () => NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const result = await response.json();
  assert.equal(result.mode, "shadow");
  assert.equal(result.wouldTrigger, 1);
  assert.doesNotMatch(JSON.stringify(result), /TCS|threshold|test-only-secret|userId/);
});

test("actual route is disabled without preview opt-in", async () => {
  const original = process.env.ALERTS_INTRADAY_SHADOW_ENABLED;
  try {
    delete process.env.ALERTS_INTRADAY_SHADOW_ENABLED;
    assert.equal((await POST(req())).status, 404);
  } finally {
    if (original === undefined) delete process.env.ALERTS_INTRADAY_SHADOW_ENABLED;
    else process.env.ALERTS_INTRADAY_SHADOW_ENABLED = original;
  }
});
