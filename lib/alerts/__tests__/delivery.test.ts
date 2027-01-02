import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIntradayFixtures } from "../intraday";
import { runIntradayDelivery, type DeliveryStore, type DeliveryEvidence } from "../delivery";
import { handleStagingDelivery } from "../stagingDelivery";
import { instrumentKey, type AlertInstrument, type PricedQuote } from "../quotes";
const NOW = Date.parse("2026-10-26T08:35:00Z");
const basic = { assetType: "stock", symbol: "TCS", condition: "above", threshold: 100 };
const fixture = parseIntradayFixtures({ rules: [basic] }, NOW)![0];
const key = "00000000-0000-4000-8000-000000000001";
const quote = (items: AlertInstrument[], price = 101) => new Map(items.map((item): [string, PricedQuote] => [instrumentKey(item), { price, quoteTime: NOW - 60_000, changePercent: 3, currency: "INR", source: "Upstox" }]));
function fakeStore(overrides: Partial<DeliveryStore> = {}) {
  const commits: DeliveryEvidence[] = [];
  let releases = 0;
  const store: DeliveryStore = {
    claim: async () => ({ token: "lease", rules: [{ alertId: key, revision: 2, fixture }] }),
    commit: async (_token, evidence) => { commits.push(evidence); return "delivered"; },
    release: async () => { releases++; },
    ...overrides,
  };
  return { store, commits, releases: () => releases };
}
test("delivery uses claimed snapshots and provider evidence, commits then releases", async () => {
  const f = fakeStore();
  const result = await runIntradayDelivery(f.store, async items => quote(items), () => NOW);
  assert.equal(result.busy, false);
  if (!result.busy) assert.equal(result.outcomes.delivered, 1);
  assert.equal(f.commits[0].revision, 2);
  assert.equal(f.commits[0].sessionKey, "IN:2026-10-26");
  assert.equal(f.commits[0].quoteTime, new Date(NOW - 60_000).toISOString());
  assert.match(f.commits[0].body, /Upstox/);
  assert.equal(f.releases(), 1);
});
test("a busy lease performs no provider calls or writes", async () => {
  const f = fakeStore({ claim: async () => null });
  assert.deepEqual(await runIntradayDelivery(f.store, async () => { assert.fail("called"); }, () => NOW), { busy: true });
  assert.equal(f.releases(), 0);
});
test("closed or stale quotes cannot reach the atomic commit", async () => {
  const weekend = Date.parse("2026-10-25T08:35:00Z");
  const f = fakeStore();
  await runIntradayDelivery(f.store, async () => { assert.fail("called"); }, () => weekend);
  const stale = fakeStore();
  await runIntradayDelivery(stale.store, async items => new Map([...quote(items)].map(([k, v]) => [k, { ...v, quoteTime: NOW - 1_000_000 }])), () => NOW);
  assert.equal(stale.commits.length, 0);
  assert.equal(stale.releases(), 1);
});
test("lease loss and changed rules are reported; lost lease stops subsequent commits", async () => {
  const other = { ...fixture, condition: "below" as const, threshold: 150 };
  let calls = 0;
  const f = fakeStore({
    claim: async () => ({ token: "lease", rules: [{ alertId: key, revision: 1, fixture }, { alertId: "other", revision: 1, fixture: other }] }),
    commit: async () => { calls++; return "lease_lost"; },
  });
  const r = await runIntradayDelivery(f.store, async items => quote(items), () => NOW);
  assert.equal(calls, 1);
  assert.ok(!r.busy && r.outcomes.lease_lost === 1);
  assert.equal(f.releases(), 1);
});
test("database failure does not claim delivery and always releases the lease", async () => {
  const f = fakeStore({ commit: async () => { throw Error("database"); } });
  const r = await runIntradayDelivery(f.store, async items => quote(items), () => NOW);
  assert.ok(!r.busy && r.failures === 1 && r.outcomes.delivered === 0);
  assert.equal(f.releases(), 1);
});
test("staging route fails closed and does not accept an account override", async () => {
  const config = { deployment: "preview", enabled: "true", secret: "staging-only", url: "https://example.invalid", key: "fake", testUser: key };
  const req = (body?: string, secret = "staging-only") => new Request("https://preview.invalid/api/alerts/staging-delivery", { method: "POST", headers: { authorization: "Bearer " + secret }, body });
  const noStore = () => { assert.fail("store constructed"); };
  for (const cfg of [{ ...config, deployment: "production" }, { ...config, enabled: "false" }, { ...config, testUser: undefined }, { ...config, url: undefined }]) {
    assert.equal((await handleStagingDelivery(req(), cfg, noStore)).status, 404);
  }
  assert.equal((await handleStagingDelivery(req(undefined, "bad"), config, noStore)).status, 401);
  assert.equal((await handleStagingDelivery(req('{"user":"other"}'), config, noStore)).status, 400);
  const f = fakeStore();
  const response = await handleStagingDelivery(req(), config, () => f.store, async items => quote(items), () => NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.doesNotMatch(await response.text(), /TCS|staging-only|threshold|00000000/);
});
