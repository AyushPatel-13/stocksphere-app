"use client";

import { useState } from "react";
import { Panel } from "@/components/ui/Page";
import { DEMO_COMPANIES, SNAPSHOT } from "@/lib/agent/discovery/fixtures";
import { stressCompany, SCENARIOS } from "@/lib/agent/discovery/studio/scenario";
import { runBacktest, SYNTHETIC_BACKTEST } from "@/lib/agent/discovery/studio/backtest";
import { documentEvidence, DOCUMENTS, type DocumentTopic } from "@/lib/agent/discovery/studio/documents";
import { sectorEvidence, PEER_UNIVERSE } from "@/lib/agent/discovery/studio/sector";
import { portfolioEvidence, DEMO_SHOCKS } from "@/lib/agent/discovery/studio/portfolio";
import { runStudioBenchmark } from "@/lib/agent/discovery/studio/benchmark";

const MODULES = { scenario: "Scenario modeling", backtest: "Backtest", documents: "Document evidence", sector: "Sector intelligence", portfolio: "Portfolio stress", benchmark: "Accuracy checks" };
type Module = keyof typeof MODULES;
const selectClass = "w-full rounded-lg border border-white/15 bg-[#101617] px-3 py-2 text-sm text-white";
const fmt = (n: number | null | undefined, suffix = "") => n == null || !Number.isFinite(n) ? "Unavailable" : n.toFixed(2)+suffix;
const companies = DEMO_COMPANIES.filter(c=>c.businessType==="non-financial");
function CompanySelect({ value, onChange, label = "Fictional company" }: {value:string;onChange:(v:string)=>void;label?:string}) {
  return <label className="block min-w-0 text-sm text-gray-300">{label}<select value={value} onChange={e=>onChange(e.target.value)} className={selectClass}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>;
}
function Metric({label,value,detail}: {label:string;value:string;detail?:string}) {
  return <div className="min-w-0 rounded-lg border border-white/10 p-3"><p className="text-xs text-gray-400">{label}</p><p className="mt-1 break-words text-lg font-semibold tabular-nums text-white">{value}</p>{detail&&<p className="mt-1 text-xs text-gray-400">{detail}</p>}</div>;
}
function ScenarioPanel() {
  const [id,setId]=useState("demo-a");
  const [preset,setPreset]=useState<keyof typeof SCENARIOS>("downside");
  const a=SCENARIOS[preset], result=stressCompany(companies.find(c=>c.id===id)!,a);
  return <>
    <p className="text-sm text-gray-300">Change financial assumptions to see conditional operating results, not a stock-price target.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2"><CompanySelect value={id} onChange={setId}/><label className="text-sm text-gray-300">Scenario<select value={preset} onChange={e=>setPreset(e.target.value as keyof typeof SCENARIOS)} className={selectClass}><option value="downside">Downside</option><option value="flat">Unchanged</option><option value="expansion">Expansion</option></select></label></div>
    <p className="mt-3 text-xs text-gray-400">Revenue {a.revenueChangePct}% · Operating margin {a.operatingMarginChangePp} pp · Free cash flow margin {a.fcfMarginChangePp} pp · Interest rate {a.interestRateChangePp} pp</p>
    {result?<><p className="mt-3 text-xs text-gray-400">Fiscal end {result.fiscalEnd} · Fictional unscaled {result.currency} units</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">{result.rows.map(row=><Metric key={row.label} label={row.label} value={fmt(row.stressed)} detail={row.baseline===null?"No baseline value":`Baseline: ${fmt(row.baseline)}`}/>)}</div>
      <p className="mt-3 text-xs text-gray-400">{result.limitations}</p></>:<p className="mt-3 text-sm text-gray-400">Compatible financial inputs unavailable.</p>}
  </>;
}
function BacktestPanel(){
  const [fee,setFee]=useState(20);
  const r=runBacktest({...SYNTHETIC_BACKTEST,feeBps:fee})!;
  return <>
    <p className="text-sm text-gray-300">Fictional observations replayed chronologically; signals published on the execution date cannot be used until a later observation.</p>
    <label className="mt-3 block text-sm text-gray-300">Transaction cost: {fee} basis points<input aria-label="Transaction cost" className="mt-2 block w-full" type="range" min={0} max={100} step={10} value={fee} onChange={e=>setFee(Number(e.target.value))}/></label>
    <div className="mt-3 grid grid-cols-2 gap-2"><Metric label="Strategy return" value={fmt(r.returnPct,"%")}/><Metric label="Equal-weight benchmark" value={fmt(r.benchmarkReturnPct,"%")}/><Metric label="Strategy sampled drawdown" value={fmt(r.maxDrawdown,"%")}/><Metric label="Benchmark sampled drawdown" value={fmt(r.benchmarkDrawdown,"%")}/></div>
    <div className="mt-4 space-y-2">{r.steps.map(s=><div key={s.execution} className="rounded-lg border border-white/10 p-3 text-sm"><p className="font-medium text-white">{s.execution} → {s.end}</p><p className="mt-1 text-xs text-gray-400">Positions: {s.selected.join(", ")||"Cash only"} · Trade cost {fmt(s.cost)} · Index values from 100</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs"><span>Strategy: {fmt(s.wealth)}</span><span>Benchmark: {fmt(s.benchmark)}</span></div></div>)}</div>
    <p className="mt-3 text-xs text-gray-400">{r.assumptions}</p>
  </>;
}
function DocumentPanel(){
  const [id,setId]=useState("demo-a"),[topic,setTopic]=useState<DocumentTopic|"all">("all");
  const rows=documentEvidence(DOCUMENTS,id,SNAPSHOT,topic);
  return <>
    <p className="text-sm text-gray-300">Inspect curated exact excerpts from fictional annual reports and earnings calls. Management statements are not verified outcomes.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2"><CompanySelect value={id} onChange={setId}/><label className="text-sm text-gray-300">Evidence topic<select className={selectClass} value={topic} onChange={e=>setTopic(e.target.value as DocumentTopic|"all")}><option value="all">All topics</option><option value="growth">Growth</option><option value="cash">Cash flow</option><option value="risk">Risk</option><option value="guidance">Management guidance</option></select></label></div>
    <div className="mt-3 space-y-2">{rows.length?rows.map(r=><article key={r.id} className="rounded-lg border border-white/10 p-3"><p className="text-xs font-medium text-emerald-300">{r.topic} · {r.type} · {r.publishedOn}</p><blockquote className="mt-2 text-sm text-white">“{r.excerpt}”</blockquote><p className="mt-2 text-xs text-gray-400">{r.classification} · {r.documentId} · characters {r.start}–{r.end}</p></article>):<p className="text-sm text-gray-400">No eligible excerpts available by {SNAPSHOT}.</p>}</div>
  </>;
}
function SectorPanel(){
  const [id,setId]=useState("demo-a");
  const r=sectorEvidence(PEER_UNIVERSE,id)!;
  return <>
    <p className="text-sm text-gray-300">Compare fundamentals against same-sector, same-period fictional peers, excluding the selected company itself.</p>
    <div className="mt-3"><CompanySelect value={id} onChange={setId}/></div>
    <p className="mt-3 text-xs text-gray-400">{r.sector} · Peers: {r.peerNames.join(", ")||"None"}</p>
    <div className="mt-3 space-y-2">{r.metrics.map(m=><div key={m.metric} className="rounded-lg border border-white/10 p-3 text-sm"><p className="font-medium text-white">{m.label}</p><div className="mt-1 grid grid-cols-2 gap-2"><span>Company: {fmt(m.own,m.unit)}</span><span>Peer median: {fmt(m.peerMedian,m.unit)}</span></div><p className="mt-1 text-xs text-gray-400">Comparable inputs: {m.coverage}/{m.possiblePeers}</p></div>)}</div><p className="mt-3 text-xs text-gray-400">{r.note}</p>
  </>;
}
function PortfolioPanel(){
  const [first,setFirst]=useState(50),[second,setSecond]=useState(30);
  const weights=[first,second,100-first-second];
  const holdings=weights.flatMap((weightPct,i)=>weightPct? [{id:["demo-a","demo-b","demo-c"][i],weightPct}]:[]);
  const p=portfolioEvidence(DEMO_COMPANIES,holdings,DEMO_SHOCKS)!;
  return <>
    <p className="text-sm text-gray-300">Adjust an entirely fictional allocation and inspect concentration and conditional sector-shock exposure.</p>
    <label className="mt-3 block text-sm text-gray-300">Example A weight: {first}%<input aria-label="Example A weight" type="range" className="block w-full" min={0} max={100-second} step={5} value={first} onChange={e=>setFirst(Number(e.target.value))}/></label>
    <label className="mt-3 block text-sm text-gray-300">Example B weight: {second}%<input aria-label="Example B weight" type="range" className="block w-full" min={0} max={100-first} step={5} value={second} onChange={e=>setSecond(Number(e.target.value))}/></label>
    <p className="mt-1 text-sm text-gray-400">Example C weight: {weights[2]}%</p>
    <div className="mt-3 grid grid-cols-2 gap-2"><Metric label="Hypothetical portfolio shock" value={fmt(p.stressPct,"%")}/><Metric label="Largest holding" value={fmt(p.largestHoldingPct,"%")}/><Metric label="Concentration index (0–1)" value={fmt(p.concentrationIndex)}/><Metric label="Shock coverage" value={fmt(p.coveredWeightPct,"%")}/></div>
    <div className="mt-3 space-y-2">{p.rows.map(r=><div key={r.id} className="rounded-lg border border-white/10 p-3 text-sm"><p>{r.name}</p><p className="mt-1 text-xs text-gray-400">{r.weightPct}% weight · sector shock {fmt(r.shock,"%")} · contribution {fmt(r.contributionPp," pp")}</p></div>)}</div>
    <p className="mt-3 text-xs text-gray-400">{p.note}</p>
  </>;
}
function BenchmarkPanel(){
  const rows=runStudioBenchmark();
  return <><p className="text-sm text-gray-300">Fixed synthetic regression checks, including adversarial evidence-order output. These do not measure real-world forecasting accuracy or model performance.</p>
    <p className="mt-3 text-lg font-semibold text-white">{rows.filter(r=>r.pass).length}/{rows.length} checks passed</p><ul className="mt-3 space-y-2">{rows.map(r=><li key={r.name} className="flex justify-between gap-3 rounded-lg border border-white/10 p-3 text-sm"><span>{r.name}</span><span className={r.pass?"text-emerald-300":"text-red-300"}>{r.pass?"Pass":"Fail"}</span></li>)}</ul></>;
}
export default function DiscoveryStudio(){
  const [module,setModule]=useState<Module>("scenario");
  return <Panel className="mb-5"><h2 className="text-lg font-semibold">Research studio</h2><p className="mt-1 text-sm text-gray-400">Six synthetic research exercises. No live data, model calls, or personal holdings.</p>
    <div role="group" aria-label="Research studio module" className="my-4 flex flex-wrap gap-2">{(Object.keys(MODULES) as Module[]).map(key=><button type="button" key={key} aria-pressed={module===key} onClick={()=>setModule(key)} className={`rounded-lg border px-3 py-2 text-sm ${module===key?"border-emerald-400 text-emerald-300":"border-white/15 text-gray-300"}`}>{MODULES[key]}</button>)}</div>
    {module==="scenario"?<ScenarioPanel/>:module==="backtest"?<BacktestPanel/>:module==="documents"?<DocumentPanel/>:module==="sector"?<SectorPanel/>:module==="portfolio"?<PortfolioPanel/>:<BenchmarkPanel/>}
  </Panel>;
}
