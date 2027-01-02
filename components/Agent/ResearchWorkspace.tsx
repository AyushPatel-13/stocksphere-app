"use client";

import Link from "next/link";
import { useRef } from "react";
import { useAgentChat } from "@/lib/agent/client/useAgentChat";
import { useSignedIn } from "@/lib/client/useSignedIn";
import AgentInput from "./AgentInput";
import AgentMessages from "./AgentMessages";
import ResearchBuilder from "./ResearchBuilder";

export default function ResearchWorkspace({ showDiscoveryDemo = false }: { showDiscoveryDemo?: boolean }) {
  const chat = useAgentChat({ symbol: null });
  const signedIn = useSignedIn();
  const conversation = useRef<HTMLElement>(null);
  function runGuidedResearch(question: string) {
    chat.send(question);
    conversation.current?.focus();
  }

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
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <ResearchBuilder onRun={runGuidedResearch} disabled={!signedIn || chat.isSending} />
        </div>
        <section ref={conversation} tabIndex={-1} aria-label="Research conversation" className="flex h-[min(760px,calc(100dvh-9rem))] min-h-[480px] lg:h-[min(760px,calc(100dvh-13rem))] lg:min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c1012] focus-visible:ring-2 focus-visible:ring-emerald-400 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {!signedIn && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/15 bg-emerald-400/5 px-4 py-3 text-sm text-gray-300">
              <span>Sign in to ask questions and run research.</span>
              <Link href="/login" className="rounded-lg bg-emerald-400 px-3 py-2 font-semibold text-black hover:bg-emerald-300">Sign in</Link>
            </div>
          )}
          <AgentMessages messages={chat.messages} isSending={chat.isSending} failure={chat.failure}
            symbol={null} onSelect={chat.send} onRetry={chat.retry} onConsent={chat.answerConsent} disabled={!signedIn} workspace />
          <AgentInput symbol={null} onSend={chat.send} busy={chat.isSending} disabled={!signedIn} maxLength={chat.inputLimit} />
        </section>
        <aside className="space-y-4 lg:col-start-2 lg:row-start-2">
          {showDiscoveryDemo && (
            <Link href="/research/discovery" prefetch={false} className="block rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-5 hover:border-emerald-400/60">
              <p className="text-xs font-semibold text-emerald-300">Synthetic research lab</p>
              <h2 className="mt-2 font-semibold text-white">Multibagger Discovery</h2>
              <p className="mt-2 text-sm text-gray-300">Explore growth, cash flow and valuation criteria with fictional companies.</p>
              <p className="mt-4 text-sm font-medium text-emerald-300">Open lab →</p>
            </Link>
          )}
          <section className="rounded-2xl border border-white/10 bg-[#101416] p-5 text-sm leading-relaxed text-gray-400">
            <h2 className="mb-2 font-semibold text-white">Know the limits</h2>
            <p>Quotes may be delayed. Check sources, timestamps and missing-data notices. AI can make mistakes; research is not investment advice.</p>
            <Link href="/screener" prefetch={false} className="mt-4 inline-block font-medium text-emerald-300 hover:underline">Explore the screener →</Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
