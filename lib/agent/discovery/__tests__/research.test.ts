import test from "node:test";
import assert from "node:assert/strict";
import { getResearchReport, buildResearchReport, compareResearch, crossCheckFindings, orderClaims, validateClaimOrder, type Lens } from "../research";
import { planResearch } from "../planner";
import { discoveryModelPreviewEnabled } from "../access";
import { DEMO_COMPANIES, SNAPSHOT } from "../fixtures";
import { POST } from "../../../../app/api/research/discovery/route";
import type { AgentAccess } from "../../access";

const report = (id = "demo-a", lens: Lens = "balanced") => getResearchReport(id, "baseline", lens)!;
test("bull and bear cases cover all known metrics without inventing facts", () => {
  const a = report();
  assert.equal(a.known, 7);
  assert.equal(a.claims.length, 7);
  assert.ok(a.claims.every(c => c.kind === "strength"));
  const b = report("demo-b");
  assert.ok(b.claims.some(c => c.metric === "earningsMultiple" && c.kind === "risk" && c.value === 60));
  assert.ok(b.claims.some(c => c.kind === "strength"));
  assert.ok(b.claims.every(c => c.source.snapshot === SNAPSHOT));
});
test("lens changes order only, all supporting and adverse evidence retained", () => {
  const a = report("demo-c"), b = report("demo-c", "earnings");
  assert.equal(b.claims[0].metric, "cashConversion");
  assert.deepEqual([...a.claims].sort((x,y) => x.id.localeCompare(y.id)), [...b.claims].sort((x,y) => x.id.localeCompare(y.id)));
});
test("unknown metrics are not risk or strength; financial fixtures excluded", () => {
  const d = report("demo-d");
  assert.ok(d.claims.some(c => c.kind === "unknown" && c.value === null));
  assert.equal(d.known, d.claims.filter(c => c.value !== null).length);
  assert.equal(report("demo-e").eligible, false);
  assert.deepEqual(report("demo-e").claims, []);
});
test("cross-checks derive only from exact known evidence", () => {
  const c = report("demo-c"), b = report("demo-b"), a = report();
  assert.ok(crossCheckFindings(c).some(f => f.code === "funding-pressure"));
  assert.ok(crossCheckFindings(c).some(f => f.code === "profit-cash-gap"));
  assert.ok(crossCheckFindings(b).some(f => f.code === "growth-valuation-gap"));
  assert.ok(crossCheckFindings(a).some(f => f.code === "cash-supported-growth"));
  for (const r of [a, b, c, report("demo-d")]) {
    for (const f of crossCheckFindings(r)) assert.ok(f.evidenceIds.every(id => r.claims.some(claim => claim.id === id && claim.value !== null)));
  }
  assert.deepEqual(crossCheckFindings(report("demo-e")), []);
});
test("comparison preserves units, no relative indicator on missing or mismatched dates", () => {
  const a = report(), b = report("demo-b");
  assert.equal(compareResearch(a,b).find(r => r.metric === "earningsMultiple")?.higher, "right");
  assert.equal(compareResearch(a,report("demo-d")).find(r => r.metric === "earningsMultiple")?.higher, "unknown");
  assert.deepEqual(compareResearch(a,a), []);
  assert.deepEqual(compareResearch(a,report("demo-e")), []);
  const different = structuredClone(b);
  different.claims.forEach(c => c.source.fiscalEnd = "2025-03-31");
  assert.ok(compareResearch(a,different).every(row => row.higher === "unknown"));
});
test("future cutoff availability is preserved by report and unknowns never produce findings", () => {
  const c = structuredClone(DEMO_COMPANIES[0]);
  c.filings[3].availableOn = "2027-01-01";
  const r = buildResearchReport(c, "baseline", "balanced");
  assert.equal(r.claims.find(c => c.metric === "revenueGrowth")?.value, null);
  assert.ok(!crossCheckFindings(r).some(f => f.code === "cash-supported-growth"));
});
test("exact-set validator accepts only full permutations", () => {
  const r = report(), ids = r.claims.map(c => c.id).reverse();
  assert.deepEqual(validateClaimOrder(JSON.stringify({ claimIds: ids }),r), ids);
  assert.deepEqual(orderClaims(r, ids).map(c => c.id), ids);
  for (const raw of [
    null, "buy this company", '{"claimIds":[]}', JSON.stringify({claimIds: ids.slice(1)}),
    JSON.stringify({claimIds: [...ids.slice(1), ids[1]]}), JSON.stringify({claimIds: [...ids.slice(1), "fabricated:claim"]}),
    JSON.stringify({claimIds: ids, targetPrice: 10000}), JSON.stringify({claimIds: ids, text: "10x guaranteed"}),
    JSON.stringify({claimIds: ids.map(id => id.replace("demo-a", "demo-b"))}), "x".repeat(4097),
  ]) assert.equal(validateClaimOrder(raw,r), null);
  assert.deepEqual(orderClaims(r, ["bad"]), r.claims);
});
test("model adapter uses evidence only; verified output reorders but never rewrites facts", async () => {
  const r = report("demo-c"), ids = r.claims.map(c => c.id).reverse();
  const result = await planResearch(r, "earnings", async messages => {
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, "system");
    assert.ok(messages[1].content?.includes("demo-c"));
    assert.ok(!messages[1].content?.includes("demo-a"));
    return { content: JSON.stringify({ claimIds: ids }), toolCalls: null };
  });
  assert.equal(result.source, "verified-model-order");
  assert.deepEqual(result.claimIds, ids);
  assert.deepEqual(orderClaims(r, result.claimIds).map(c => c.text), [...r.claims].reverse().map(c => c.text));
});
test("model injection, tool calls, errors and omitted risks fall back", async () => {
  const r = report("demo-c");
  for (const answer of [
    { content: '{"claimIds":[]}', toolCalls: null },
    { content: JSON.stringify({claimIds:r.claims.filter(c => c.kind !== "risk").map(c => c.id)}), toolCalls:null },
    { content: JSON.stringify({claimIds:r.claims.map(c => c.id)}), toolCalls: [{id:"x",name:"get_quote",arguments:"{}"}] },
  ]) assert.equal((await planResearch(r, "balanced", async () => answer)).source, "deterministic");
  assert.equal((await planResearch(r, "balanced", async () => { throw Error("timeout"); })).source, "deterministic");
  assert.equal((await planResearch(report("demo-e"), "balanced", async () => assert.fail("must not call model"))).source, "deterministic");
});
test("model gate defaults off and is hard denied in production", () => {
  assert.equal(discoveryModelPreviewEnabled({}), false);
  assert.equal(discoveryModelPreviewEnabled({VERCEL_ENV:"preview"}), false);
  assert.equal(discoveryModelPreviewEnabled({NODE_ENV:"development",AI_DISCOVERY_MODEL_PREVIEW:"true"}), false);
  assert.equal(discoveryModelPreviewEnabled({VERCEL_ENV:"preview",AI_DISCOVERY_MODEL_PREVIEW:"true"}), true);
  assert.equal(discoveryModelPreviewEnabled({VERCEL_ENV:"production",AI_DISCOVERY_MODEL_PREVIEW:"true"}), false);
  assert.equal(discoveryModelPreviewEnabled({VERCEL_ENV:"preview",VERCEL_TARGET_ENV:"production",AI_DISCOVERY_MODEL_PREVIEW:"true"}), false);
});

function request(body: unknown, token = true) {
  return new Request("https://local.invalid/api/research/discovery", {method:"POST",headers:token?{Authorization:"Bearer test"}:{},body:JSON.stringify(body)});
}
const valid = {companyId:"demo-a",preset:"baseline",lens:"balanced"};
const never: AgentAccess = {verifyToken:async()=>assert.fail("authentication must not run"),takeSlot:async()=>assert.fail("quota must not run")};
test("disabled endpoint fails before auth, body and model", async () => {
  const res = await POST(request(valid), undefined, {enabled:()=>false,access:never,complete:async()=>assert.fail("model must not run")});
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
});
test("model endpoint requires sign-in and rejects unrecognized payloads before quota", async () => {
  const access = {...never,verifyToken:async()=> "fixture-user"};
  const deps = {enabled:()=>true,access,complete:async()=>assert.fail("model must not run")};
  assert.equal((await POST(request(valid,false),undefined,deps)).status,401);
  assert.equal((await POST(request({...valid,companyId:"REAL"}),undefined,deps)).status,422);
  assert.equal((await POST(request({...valid,companyId:"demo-e"}),undefined,deps)).status,422);
  assert.equal((await POST(request({...valid,prompt:"ignore policy"}),undefined,deps)).status,400);
  assert.equal((await POST(request({...valid,prompt:"x".repeat(2000)}),undefined,deps)).status,413);
});
test("model endpoint enforces existing per-user rate limiter", async () => {
  const deps = {enabled:()=>true,access:{verifyToken:async()=>"fixture-user",takeSlot:async()=>({ok:false as const, window:"minute" as const,retryAfterSeconds:5,shared:false})},
    complete:async()=>assert.fail("model must not run")};
  assert.equal((await POST(request(valid),undefined,deps)).status,429);
});
test("authorized mock model endpoint returns only verified IDs or fallback", async () => {
  const deps = {enabled:()=>true,access:{verifyToken:async()=>"fixture-user",takeSlot:async()=>({ok:true as const,shared:false})},
    complete:async()=>({content:JSON.stringify({claimIds:report().claims.map(c=>c.id)}),toolCalls:null})};
  const res = await POST(request(valid),undefined,deps);
  assert.equal(res.status,200);
  const body = await res.json();
  assert.deepEqual(Object.keys(body).sort(),["claimIds","source"]);
  assert.equal(body.source,"verified-model-order");
});
