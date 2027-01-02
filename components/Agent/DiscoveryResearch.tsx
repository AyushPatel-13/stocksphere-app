"use client";

import { useState } from "react";
import { Panel } from "@/components/ui/Page";
import { DEMO_COMPANIES } from "@/lib/agent/discovery/fixtures";
import { type Preset } from "@/lib/agent/discovery/engine";
import { compareResearch, crossCheckFindings, getResearchReport, LENSES, orderClaims, validateClaimOrder, type Lens, type ResearchReport, type ClaimKind, type EvidenceClaim } from "@/lib/agent/discovery/research";
import { supabase } from "@/lib/supabase";

const GROUPS: { kind: ClaimKind; title: string; color: string; empty: string }[] = [
  { kind: "strength", title: "Bull case · Supporting evidence", color: "text-emerald-300", empty: "No supporting metrics pass this preset." },
  { kind: "risk", title: "Bear case · Risk indicators", color: "text-amber-300", empty: "No measured metrics miss this preset. This does not establish absence of risk." },
  { kind: "unknown", title: "Evidence gaps", color: "text-gray-300", empty: "No missing metrics in this exercise." },
];
const selectStyle = "w-full rounded-lg border border-white/15 bg-[#101617] px-3 py-2 text-white";
function EvidenceItem({ claim }: { claim: EvidenceClaim }) {
  return <li className="rounded-lg border border-white/10 p-3">
    <p className="text-sm text-gray-200">{claim.text}</p>
    <details className="mt-2 text-xs text-gray-400">
      <summary className="cursor-pointer text-emerald-300">Source and cutoff</summary>
      <p className="mt-1">Source: repository-owned fictional fixture. Snapshot {claim.source.snapshot}.</p>
      {claim.source.fiscalEnd && <p>Fiscal end: {claim.source.fiscalEnd} · Filing available: {claim.source.filingAvailableOn}</p>}
      {claim.source.growthFrom && <p>Growth window: {claim.source.growthFrom} to {claim.source.fiscalEnd}</p>}
      {claim.source.valuationObservedOn && <p>Valuation observed: {claim.source.valuationObservedOn}</p>}
      <p className="break-all">Evidence ID: {claim.id}</p>
    </details>
  </li>;
}
function ResearchReportView({ report, lens, allowModel }: { report: ResearchReport; lens: Lens; allowModel: boolean }) {
  const [ordering, setOrdering] = useState<string[] | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "verified-model-order" | "deterministic" | "failed">("idle");
  const claims = orderClaims(report, ordering);
  const findings = crossCheckFindings(report);
  async function prioritize() {
    setState("busy");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw Error("Signed out");
      const response = await fetch("/api/research/discovery", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ companyId: report.companyId, preset: report.preset, lens }),
      });
      if (!response.ok) throw Error("Unavailable");
      const result: unknown = await response.json();
      if (!result || typeof result !== "object" || !("source" in result) || !("claimIds" in result) ||
          !Array.isArray(result.claimIds) || result.claimIds.some(id => typeof id !== "string") ||
          (result.source !== "verified-model-order" && result.source !== "deterministic")) throw Error("Invalid response");
      if (!validateClaimOrder(JSON.stringify({ claimIds: result.claimIds }), report)) throw Error("Unverified evidence order");
      setOrdering(result.claimIds);
      setState(result.source);
    } catch { setOrdering(null); setState("failed"); }
  }
  if (!report.eligible) return <p className="mt-4 text-sm text-gray-300">This example is outside the methodology. No bull/bear claims are generated.</p>;
  return <>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-gray-300"><strong className="text-white">{report.known}/{report.total}</strong> metrics supported · Evidence coverage, not confidence or probability</p>
      {allowModel && report.known > 0 && <button disabled={state === "busy"} onClick={prioritize} className="rounded-lg border border-emerald-400/40 px-3 py-2 text-sm text-emerald-300 disabled:opacity-50">{state === "busy" ? "Organizing evidence…" : "AI prioritize evidence"}</button>}
    </div>
    {allowModel && <p role="status" className="mt-2 text-xs text-gray-400">{state === "verified-model-order" ? "Model ordering validated. All original evidence retained." : state === "failed" ? "Model unavailable or sign-in required. Showing deterministic evidence." : state === "deterministic" ? "Model output was not usable. Showing deterministic evidence." : "Optional preview model ordering sends fictional evidence only."}</p>}
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {GROUPS.map(group => {
        const items = claims.filter(c => c.kind === group.kind);
        return <section key={group.kind} className="min-w-0">
          <h3 className={`mb-2 text-sm font-semibold ${group.color}`}>{group.title}</h3>
          {items.length ? <ul className="space-y-2">{items.map(claim => <EvidenceItem key={claim.id} claim={claim} />)}</ul> :
            <p className="rounded-lg border border-white/10 p-3 text-sm text-gray-400">{group.empty}</p>}
        </section>;
      })}
    </div>
    <section className="mt-5 border-t border-white/10 pt-4">
      <h3 className="font-semibold">Earnings quality & risk cross-checks</h3>
      {findings.length ? <ul className="mt-3 space-y-3">{findings.map(finding => <li key={finding.code} className="rounded-lg border border-white/10 p-3">
        <p className="text-sm font-medium text-white">{finding.title}</p>
        <p className="mt-1 text-sm text-gray-300">{finding.explanation}</p>
        <p className="mt-1 text-sm text-emerald-300">Research question: {finding.question}</p>
        <details className="mt-2 text-xs text-gray-400"><summary className="cursor-pointer">Supporting evidence IDs</summary>
          {finding.evidenceIds.map(id => <p className="break-all" key={id}>{id}</p>)}
        </details>
      </li>)}</ul> : <p className="mt-2 text-sm text-gray-400">No cross-check rule triggered. This is not evidence of low risk.</p>}
    </section>
    <details className="mt-4 text-sm text-gray-400"><summary className="cursor-pointer text-emerald-300">Research limitations</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">{report.limitations.map(note => <li key={note}>{note}</li>)}</ul>
    </details>
  </>;
}

export default function DiscoveryResearch({ preset, allowModel }: { preset: Preset; allowModel: boolean }) {
  const [companyId, setCompanyId] = useState("demo-a");
  const [peerId, setPeerId] = useState("demo-b");
  const [lens, setLens] = useState<Lens>("balanced");
  const report = getResearchReport(companyId, preset, lens)!;
  const peer = getResearchReport(peerId, preset, lens)!;
  const comparisons = compareResearch(report, peer);
  return <Panel className="mb-5">
    <h2 className="text-lg font-semibold text-white">Evidence research desk</h2>
    <p className="mt-1 text-sm text-gray-300">A transparent explanation of every criterion, with risk indicators and source details. Focus changes ordering, never the underlying evidence.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <label className="min-w-0 text-sm text-gray-300">Research company
        <select className={selectStyle} value={companyId} onChange={e => setCompanyId(e.target.value)}>{DEMO_COMPANIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </label>
      <label className="min-w-0 text-sm text-gray-300">Research lens
        <select className={selectStyle} value={lens} onChange={e => setLens(e.target.value as Lens)}>{(Object.keys(LENSES) as Lens[]).map(key => <option key={key} value={key}>{LENSES[key]}</option>)}</select>
      </label>
      <label className="min-w-0 text-sm text-gray-300">Compare with
        <select className={selectStyle} value={peerId} onChange={e => setPeerId(e.target.value)}>{DEMO_COMPANIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </label>
    </div>
    <ResearchReportView key={`${companyId}:${preset}:${lens}`} report={report} lens={lens} allowModel={allowModel} />
    <section className="mt-6 border-t border-white/10 pt-4">
      <h3 className="font-semibold">Side-by-side evidence</h3>
      <p className="mt-1 text-xs text-gray-400">Higher does not mean better. Cross-sector values are not necessarily comparable. Different dates or missing values prevent a relative comparison.</p>
      {comparisons.length ? <>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm text-gray-300"><p className="min-w-0 break-words">A: {report.companyName}</p><p className="min-w-0 break-words">B: {peer.companyName}</p></div>
        <dl className="mt-3 space-y-2">
          {comparisons.map(row => <div key={row.metric} className="rounded-lg border border-white/10 p-3">
            <dt className="text-sm text-gray-300">{row.label}</dt>
            <dd className="mt-1 grid grid-cols-2 gap-3 text-sm tabular-nums">
              <span>A: {row.left === null ? "—" : row.left.toFixed(2) + row.unit}</span>
              <span>B: {row.right === null ? "—" : row.right.toFixed(2) + row.unit}</span>
              <span className="col-span-2 text-xs text-gray-400">{row.higher === "unknown" ? "Relative comparison unavailable" : row.higher === "equal" ? "Equal reported values" : row.higher === "left" ? "A has the higher value" : "B has the higher value"}</span>
            </dd>
          </div>)}
        </dl>
      </> : <p className="mt-3 text-sm text-gray-400">Choose two different in-scope fictional companies.</p>}
    </section>
  </Panel>;
}
