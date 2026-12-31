"use client";

import Link from "next/link";
import { useAgentChat } from "@/lib/agent/client/useAgentChat";
import { useSignedIn } from "@/lib/client/useSignedIn";
import AgentInput from "./AgentInput";
import AgentMessages from "./AgentMessages";

export default function ResearchWorkspace() {
  const chat = useAgentChat({ symbol: null });
  const signedIn = useSignedIn();

  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-gray-400 hover:text-emerald-300">Markets /</Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">StockSphere <span className="text-emerald-400">AI</span></h1>
          <p className="mt-2 text-sm text-gray-400 sm:text-base">Your market research workspace.</p>
        </div>
        <button type="button" onClick={chat.reset} disabled={chat.isSending || !chat.messages.length}
          className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-gray-200 hover:border-emerald-400/50 disabled:cursor-not-allowed disabled:opacity-40">
          + New conversation
        </button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-label="Research conversation" className="flex h-[min(760px,calc(100dvh-13rem))] min-h-[480px] min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c1012]">
          {!signedIn && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/15 bg-emerald-400/5 px-4 py-3 text-sm text-gray-300">
              <span>Sign in to ask questions and run research.</span>
              <Link href="/login" className="rounded-lg bg-emerald-400 px-3 py-2 font-semibold text-black hover:bg-emerald-300">Sign in</Link>
            </div>
          )}
          <AgentMessages messages={chat.messages} isSending={chat.isSending} failure={chat.failure}
            symbol={null} onSelect={chat.send} onRetry={chat.retry} onConsent={chat.answerConsent} workspace />
          <AgentInput symbol={null} onSend={chat.send} busy={chat.isSending} maxLength={chat.inputLimit} />
        </section>
        <aside className="space-y-4">
          <section className="rounded-2xl border border-white/10 bg-[#101416] p-5">
            <h2 className="font-semibold text-white">Research with evidence</h2>
            <ul className="mt-4 space-y-4 text-sm leading-relaxed text-gray-400">
              <li><strong className="block text-gray-100">Company research</strong> Business, financials, historical returns and recent news.</li>
              <li><strong className="block text-gray-100">Stock comparisons</strong> Compare valuation, returns and drawdowns side by side.</li>
              <li><strong className="block text-gray-100">Bull vs bear</strong> Explore both sides of an investment thesis.</li>
              <li><strong className="block text-gray-100">Portfolio review</strong> Review allocation and risk with your permission.</li>
            </ul>
          </section>
          <section className="rounded-2xl border border-white/10 bg-[#101416] p-5 text-sm leading-relaxed text-gray-400">
            <h2 className="mb-2 font-semibold text-white">Know the limits</h2>
            <p>Quotes may be delayed. Check sources, timestamps and missing-data notices. AI can make mistakes; research is not investment advice.</p>
            <Link href="/screener" className="mt-4 inline-block font-medium text-emerald-300 hover:underline">Explore the screener →</Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
