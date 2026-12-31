import test from "node:test";
import assert from "node:assert/strict";
import { createEquityHealth } from "../equityHealth";
const key = "NSE_EQ|INE467B01029";
const good = { data: { tcs: { instrument_token: key, last_price: 100 } } };
test("equity probe independently diagnoses search and full quote", async () => {
  const load = createEquityHealth(async () => null, async keys => { assert.deepEqual(keys,[key]); return good; }, () => 0, () => false);
  assert.deepEqual(await load(), { search: "unavailable", quote: "ok", cooldown: false, checkedAt: new Date(0).toISOString() });
  const invalid = createEquityHealth(async () => ({ instrument_key: "wrong" }), async () => ({ data: {} }), () => 0, () => true);
  assert.deepEqual(await invalid(), { search: "wrong_instrument", quote: "invalid_quote", cooldown: true, checkedAt: new Date(0).toISOString() });
});
test("equity health coalesces concurrent requests and respects five-minute TTL", async () => {
  let now = 0, searches = 0, quotes = 0;
  const load = createEquityHealth(async () => { searches++; return { instrument_key: key }; }, async () => { quotes++; return good; }, () => now, () => false);
  const results = await Promise.all([load(), load(), load()]);
  assert.ok(results.every(r => r.search === "ok" && r.quote === "ok"));
  now = 299_999; await load();
  assert.deepEqual([searches, quotes], [1,1]);
  now = 300_000; await load();
  assert.deepEqual([searches, quotes], [2,2]);
});
