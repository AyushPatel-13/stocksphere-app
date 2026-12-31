import test from "node:test";
import assert from "node:assert/strict";
import { createProviderObservations } from "../../utils/providerObservations";
import { withPromiseDeadline } from "../../utils/promiseDeadline";
import { takeSharedProviderSlot } from "../../utils/sharedProviderBudget";

test("passive health distinguishes unseen providers, quotes found, and no quote; remembers most recent success", async () => {
  let now = 1000;
  const health = createProviderObservations(() => now);
  assert.equal(health.snapshot()["Yahoo chart"].result, "not_observed");
  assert.equal(await health.observe("Yahoo chart", async () => 10), 10);
  now = 2000;
  assert.equal(await health.observe("Yahoo chart", async () => { throw new Error("provider down"); }), null);
  assert.deepEqual(health.snapshot()["Yahoo chart"], { result: "no_quote", checkedAt: new Date(2000).toISOString(), lastPricedAt: new Date(1000).toISOString() });
});
test("SDK deadline releases caller on a stalled lookup and keeps successful results", async () => {
  await assert.rejects(withPromiseDeadline(() => new Promise(() => {}), 5), /deadline/);
  assert.equal(await withPromiseDeadline(async () => 42, 50), 42);
  await assert.rejects(withPromiseDeadline(async () => { throw new Error("upstream"); }), /upstream/);
});
test("shared quota is opt-in, honors denial, and fails closed when enabled", async () => {
  let calls = 0;
  const deny = async () => { calls++; return false; };
  assert.equal(await takeSharedProviderSlot("twelve_data", false, deny), true);
  assert.equal(calls, 0);
  assert.equal(await takeSharedProviderSlot("twelve_data", true, deny), false);
  assert.equal(calls, 1);
  assert.equal(await takeSharedProviderSlot("alpha_vantage", true, async () => true), true);
  assert.equal(await takeSharedProviderSlot("alpha_vantage", true, async () => { throw new Error("database unavailable"); }), false);
});
