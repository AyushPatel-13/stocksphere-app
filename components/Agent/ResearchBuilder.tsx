"use client";

import { useState } from "react";
import { MAX_SUBJECT_LENGTH, RESEARCH_MODES, researchPrompt, type ResearchMode } from "@/lib/agent/client/researchPrompt";

export default function ResearchBuilder({ onRun, disabled }: { onRun: (question: string) => void; disabled: boolean }) {
  const [mode, setMode] = useState<ResearchMode>("research");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const question = researchPrompt(mode, first, second);
  const inputClass = "min-h-11 w-full rounded-lg border border-white/15 bg-[#0c1012] px-3 text-sm text-gray-100 outline-none focus:border-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-400/30";
  return (
    <form aria-label="Guided research" onSubmit={event => {
      event.preventDefault();
      if (!disabled && question) onRun(question);
    }} className="space-y-4 rounded-2xl border border-emerald-400/20 bg-[#101816] p-5">
      <div>
        <h2 className="font-semibold text-white">Build a research question</h2>
        <p className="mt-1 text-sm text-gray-400">Choose a report, then enter any company name or ticker.</p>
      </div>
      <label className="block space-y-1 text-sm text-gray-200">
        <span>Report type</span>
        <select value={mode} onChange={event => {
          const selected = RESEARCH_MODES.find(item => item.id === event.target.value);
          if (selected) setMode(selected.id);
        }} className={inputClass}>
          {RESEARCH_MODES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      {mode !== "portfolio" && mode !== "watchlist" && (
        <label className="block space-y-1 text-sm text-gray-200">
          <span>{mode === "compare" ? "First company" : "Company"}</span>
          <input value={first} onChange={event => setFirst(event.target.value)} maxLength={MAX_SUBJECT_LENGTH} placeholder="e.g. TCS or AAPL" className={inputClass} autoComplete="off" />
        </label>
      )}
      {mode === "compare" && (
        <label className="block space-y-1 text-sm text-gray-200">
          <span>Second company</span>
          <input value={second} onChange={event => setSecond(event.target.value)} maxLength={MAX_SUBJECT_LENGTH} placeholder="e.g. INFY or MSFT" className={inputClass} autoComplete="off" />
        </label>
      )}
      {mode === "portfolio" && <p className="text-sm text-gray-400">Your holdings are only read after your permission for this review.</p>}
      {mode === "watchlist" && <p className="text-sm text-gray-400">Get a sourced quote briefing for up to six saved listings. You will be asked for permission each time.</p>}
      <button type="submit" disabled={disabled || !question} className="min-h-11 w-full rounded-xl bg-emerald-400 px-3 py-2 text-sm font-semibold text-black hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-300">Run research</button>
    </form>
  );
}
