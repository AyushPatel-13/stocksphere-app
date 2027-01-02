import test from "node:test";
import assert from "node:assert/strict";
import { stressCompany, SCENARIOS } from "../studio/scenario";
import { runBacktest, SYNTHETIC_BACKTEST, type BacktestInput } from "../studio/backtest";
import { documentEvidence, DOCUMENTS, type SyntheticDocument } from "../studio/documents";
import { sectorEvidence, PEER_UNIVERSE } from "../studio/sector";
import { portfolioEvidence, DEMO_PORTFOLIO, DEMO_SHOCKS } from "../studio/portfolio";
import { runStudioBenchmark } from "../studio/benchmark";
import { DEMO_COMPANIES, SNAPSHOT } from "../fixtures";
const close = (a:number|null|undefined,b:number) => assert.ok(typeof a==="number"&&Math.abs(a-b)<1e-8,`${a} != ${b}`);

test("scenario applies revenue shock and percentage-point margin shocks independently",()=>{
  const r=stressCompany(DEMO_COMPANIES[0],SCENARIOS.downside)!;
  close(r.rows[0].stressed,144);
  close(r.rows[1].stressed,23.2);
  close(r.rows[2].stressed,12.8);
  close(r.rows[3].stressed,0.4);
  assert.equal(r.fiscalEnd,"2026-03-31");
});
test("flat scenario preserves known results; missing cash and debt stay unavailable",()=>{
  const r=stressCompany(DEMO_COMPANIES[0],SCENARIOS.flat)!;
  for(const row of r.rows.slice(0,3)) close(row.stressed,row.baseline!);
  const d=stressCompany(DEMO_COMPANIES[3],SCENARIOS.flat)!;
  assert.equal(d.rows[2].stressed,null);
  assert.equal(d.rows[3].stressed,null);
});
test("scenario rejects financial firms, invalid assumptions, stale data and ambiguous revisions",()=>{
  assert.equal(stressCompany(DEMO_COMPANIES[4],SCENARIOS.flat),null);
  assert.equal(stressCompany(DEMO_COMPANIES[0],{...SCENARIOS.flat,revenueChangePct:-101}),null);
  assert.equal(stressCompany(DEMO_COMPANIES[0],{...SCENARIOS.flat,interestRateChangePp:NaN}),null);
  assert.equal(stressCompany(DEMO_COMPANIES[0],SCENARIOS.flat,"2029-01-01"),null);
  const c=structuredClone(DEMO_COMPANIES[0]);c.filings.push(structuredClone(c.filings[3]));
  assert.equal(stressCompany(c,SCENARIOS.flat),null);
});
const simple:BacktestInput={dataKind:"synthetic",universe:["a","b"],feeBps:0,
  frames:[{date:"2026-01-01",prices:{a:100,b:100}},{date:"2026-02-01",prices:{a:120,b:80}},{date:"2026-03-01",prices:{a:60,b:100}}],
  signals:[{id:"a",availableOn:"2025-12-31",qualifies:true},{id:"b",availableOn:"2026-01-01",qualifies:true}]};
test("backtest uses strictly prior signals and benchmark rebalances at same dates",()=>{
  const r=runBacktest(simple)!;
  assert.deepEqual(r.steps[0].selected,["a"]);
  assert.deepEqual(r.steps[1].selected,["a","b"]);
  close(r.steps[0].wealth,120);close(r.steps[0].benchmark,100);
  close(r.steps[1].wealth,105);close(r.steps[1].benchmark,87.5);
  close(r.maxDrawdown,12.5);
});
test("backtest transaction cost, cash, and future signals are explicit",()=>{
  const r=runBacktest({...simple,feeBps:100})!;
  close(r.steps[0].cost,1);close(r.steps[0].wealth,118.8);
  const cash=runBacktest({...simple,signals:[]})!;
  close(cash.returnPct,0);assert.ok(cash.steps.every(s=>s.selected.length===0));
  const future=runBacktest({...simple,signals:[{id:"a",availableOn:"2026-03-01",qualifies:true}]})!;
  close(future.returnPct,0);
});
test("backtest rejects missing prices, non-positive levels, duplicate signals and unsorted dates",()=>{
  const bad=structuredClone(simple);delete bad.frames[0].prices.a;assert.equal(runBacktest(bad),null);
  const zero=structuredClone(simple);zero.frames[0].prices.a=0;assert.equal(runBacktest(zero),null);
  assert.equal(runBacktest({...simple,signals:[...simple.signals,simple.signals[0]]}),null);
  assert.equal(runBacktest({...simple,frames:simple.frames.slice().reverse()}),null);
  assert.equal(runBacktest({...simple,feeBps:Infinity}),null);
});
test("built-in backtest has no same-day signal look-ahead",()=>{
  const r=runBacktest(SYNTHETIC_BACKTEST)!;
  assert.deepEqual(r.steps[1].selected,["demo-a"]);
  assert.ok(r.steps[2].selected.includes("demo-b"));
  assert.ok(!r.steps[4].selected.includes("demo-a"));
});
test("document evidence has exact source offsets, cutoff and topical filtering",()=>{
  const rows=documentEvidence(DOCUMENTS,"demo-a",SNAPSHOT,"all");
  assert.equal(rows.length,5);
  assert.ok(rows.every(r=>DOCUMENTS.find(d=>d.id===r.documentId)!.body.slice(r.start,r.end)===r.excerpt));
  assert.ok(rows.every(r=>r.documentId!=="A-future"));
  assert.ok(documentEvidence(DOCUMENTS,"demo-a",SNAPSHOT,"guidance").every(r=>r.classification.includes("not verified")));
  assert.deepEqual(documentEvidence(DOCUMENTS,"demo-b",SNAPSHOT,"all"),[]);
});
test("document data rejects fabricated, ambiguous, duplicate and future excerpts",()=>{
  const x: SyntheticDocument={...DOCUMENTS[0],sections:[{topic:"risk",quote:"Fabricated"}]};
  assert.deepEqual(documentEvidence([x],"demo-a",SNAPSHOT,"all"),[]);
  const y={...DOCUMENTS[0],body:"Repeated. Repeated.",sections:[{topic:"risk" as const,quote:"Repeated."}]};
  assert.deepEqual(documentEvidence([y],"demo-a",SNAPSHOT,"all"),[]);
  assert.deepEqual(documentEvidence([DOCUMENTS[0],DOCUMENTS[0]],"demo-a",SNAPSHOT,"all"),[]);
  assert.deepEqual(documentEvidence(DOCUMENTS,"demo-a","2026-02-31","all"),[]);
});
test("sector median requires two comparable peers and excludes selected company",()=>{
  const r=sectorEvidence(PEER_UNIVERSE,"demo-a")!;
  assert.equal(r.peerNames.length,2);
  const op=r.metrics.find(m=>m.metric==="operatingMargin")!;
  assert.equal(op.coverage,2);close(op.peerMedian,(20+17.86)/2);
  const multiple=r.metrics.find(m=>m.metric==="earningsMultiple")!;
  assert.equal(multiple.coverage,1);assert.equal(multiple.peerMedian,null);
  assert.equal(sectorEvidence(PEER_UNIVERSE,"demo-e"),null);
});
test("sector comparison excludes incompatible currency and periods",()=>{
  const peers=structuredClone(PEER_UNIVERSE);
  peers.find(c=>c.id==="demo-g")!.reportingCurrency="USD";
  const r=sectorEvidence(peers,"demo-a")!;
  assert.ok(r.metrics.every(m=>m.peerMedian===null));
  assert.equal(sectorEvidence([...peers,peers[0]],"demo-a"),null);
});
test("portfolio math reports concentration, coverage and weighted stress",()=>{
  const p=portfolioEvidence(DEMO_COMPANIES,DEMO_PORTFOLIO,DEMO_SHOCKS)!;
  close(p.stressPct,-15.1);close(p.concentrationIndex,0.38);close(p.largestHoldingPct,50);close(p.coveredWeightPct,100);
  const partial=portfolioEvidence(DEMO_COMPANIES,DEMO_PORTFOLIO,{Industrial:-12})!;
  assert.equal(partial.stressPct,null);assert.equal(partial.coveredWeightPct,50);
});
test("portfolio rejects real or unsupported IDs, invalid allocations, invalid shocks",()=>{
  assert.equal(portfolioEvidence(DEMO_COMPANIES,[{id:"REAL",weightPct:100}],DEMO_SHOCKS),null);
  assert.equal(portfolioEvidence(DEMO_COMPANIES,[{id:"demo-a",weightPct:99}],DEMO_SHOCKS),null);
  assert.equal(portfolioEvidence(DEMO_COMPANIES,[{id:"demo-a",weightPct:50},{id:"demo-a",weightPct:50}],DEMO_SHOCKS),null);
  assert.equal(portfolioEvidence(DEMO_COMPANIES,DEMO_PORTFOLIO,{Industrial:-101}),null);
});
test("fixed benchmark exercises every studio module and adversarial validation",()=>{
  const cases=runStudioBenchmark();
  assert.equal(cases.length,10);
  assert.deepEqual(cases.filter(c=>!c.pass),[]);
});
