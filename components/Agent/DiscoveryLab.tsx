"use client";

import Link from "next/link";
import { useState } from "react";
import { PageShell, PageHeader, Panel } from "@/components/ui/Page";
import { evaluateCompany, METRICS, PRESETS, type DiscoveryResult, type Preset } from "@/lib/agent/discovery/engine";
import DiscoveryResearch from "./DiscoveryResearch";
import DiscoveryStudio from "./DiscoveryStudio";
import { DEMO_COMPANIES, SNAPSHOT } from "@/lib/agent/discovery/fixtures";

const labels = {
  meets: "Meets criteria",
  misses: "Misses criteria",
  incomplete: "Incomplete data",
  "out-of-scope": "Out of scope",
};
const colors = {
  meets: "text-emerald-300",
  misses: "text-amber-300",
  incomplete: "text-gray-300",
  "out-of-scope": "text-gray-400",
};
type Filter = "all" | DiscoveryResult["status"];
const statuses = Object.keys(labels) as DiscoveryResult["status"][];

export default function DiscoveryLab({ allowModel = false }: { allowModel?: boolean }) {
  const [preset, setPreset] = useState<Preset>("baseline");
  const [filter, setFilter] = useState<Filter>("all");
  const results = DEMO_COMPANIES.map(company => evaluateCompany(company, SNAPSHOT, preset));
  const shown = results.filter(result => filter === "all" || result.status === filter);

  return (
    <PageShell>
      <Link href="/research" className="mb-4 inline-block text-sm text-emerald-300 hover:underline">← AI Research</Link>
      <PageHeader eyebrow="Synthetic research lab" title="Multibagger Discovery"
        description="Explore business growth, profitability, cash generation, leverage and valuation without guessing future returns." />
      <Panel className="mb-5 border-emerald-400/20 bg-emerald-400/5">
        <p className="font-semibold text-emerald-300">Fictional companies only · Snapshot {SNAPSHOT}</p>
        <p className="mt-2 text-sm leading-relaxed text-gray-300">Illustrative thresholds, not a validated investment strategy. No live quotes, real stocks, AI-generated recommendations or predicted returns. A match is not evidence of future multibagger performance.</p>
      </Panel>
      <Panel className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-semibold">Research criteria</h2>
            <div role="group" aria-label="Research preset" className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(PRESETS) as Preset[]).map(key => (
                <button key={key} type="button" aria-pressed={preset === key} onClick={() => setPreset(key)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-300 ${preset === key ? "border-emerald-400 bg-emerald-400/10 text-emerald-300" : "border-white/15 text-gray-300 hover:border-white/40"}`}>
                  {PRESETS[key].label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1 text-sm text-gray-300">
            Filter results
            <select value={filter} onChange={e => setFilter(e.target.value as Filter)} className="rounded-lg border border-white/15 bg-[#101617] px-3 py-2 text-white">
              <option value="all">All examples</option>
              {statuses.map(key => <option value={key} key={key}>{labels[key]}</option>)}
            </select>
          </label>
        </div>
        <div aria-live="polite" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {statuses.map(key => (
            <div key={key} className="rounded-xl border border-white/10 p-3">
              <p className={`text-2xl font-semibold tabular-nums ${colors[key]}`}>{results.filter(r => r.status === key).length}</p>
              <p className="mt-1 text-xs text-gray-300">{labels[key]}</p>
            </div>
          ))}
        </div>
        <details className="mt-4 text-sm text-gray-300">
          <summary className="cursor-pointer text-emerald-300">How the criteria are calculated</summary>
          <dl className="mt-3 space-y-2">
            {METRICS.map(metric => <div key={metric.key}><dt className="font-medium text-white">{metric.label}</dt><dd>{metric.definition}</dd></div>)}
          </dl>
          <p className="mt-3">Only filings available by the snapshot are considered. Missing inputs stay unknown and excluded industries use a separate methodology.</p>
        </details>
      </Panel>
      <DiscoveryResearch preset={preset} allowModel={allowModel} />
      <DiscoveryStudio />
      <p aria-live="polite" className="mb-3 text-sm text-gray-400">Showing {shown.length} of {results.length} fictional examples</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {shown.map(result => (
          <Panel key={result.id} as="article" className="flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-white">{result.name}</h2>
                <p className="mt-1 text-xs text-gray-400">{result.sector}</p>
              </div>
              <span className={`rounded-md border border-white/10 px-2 py-1 text-xs font-medium ${colors[result.status]}`}>{labels[result.status]}</span>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              {result.metrics.map(metric => {
                const definition = METRICS.find(m => m.key === metric.key)!;
                return (
                  <div key={metric.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-white/10 pb-2">
                    <dt className="text-gray-300">{definition.label}<span className="ml-2 text-xs text-gray-400"> {definition.direction === "min" ? "≥" : "≤"} {metric.threshold}{definition.unit}</span></dt>
                    <dd className="flex flex-wrap items-baseline gap-2 tabular-nums">
                      <span className="font-medium text-white">{metric.value === null ? "—" : `${metric.value.toFixed(2)}${definition.unit}`}</span>
                      <span className={`text-xs ${metric.status === "meets" ? colors.meets : metric.status === "misses" ? colors.misses : colors.incomplete}`}>{metric.status === "meets" ? "Meets" : metric.status === "misses" ? "Misses" : "Unknown"}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
            <div className="mt-4 space-y-1 text-xs leading-relaxed text-gray-400">
              {result.fiscalEnd && <p>Fiscal end: {result.fiscalEnd} · Available: {result.filingAvailableOn}</p>}
              {result.growthFrom && <p>Growth window starts: {result.growthFrom}</p>}
              {result.valuationObservedOn && <p>Valuation observation: {result.valuationObservedOn}</p>}
              {result.notes.map(note => <p key={note}>{note}</p>)}
            </div>
          </Panel>
        ))}
      </div>
      {!shown.length && <Panel>No examples match this filter.</Panel>}
    </PageShell>
  );
}
