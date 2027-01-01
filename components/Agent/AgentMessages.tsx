"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import type { ChatFailure, ChatMessage } from "@/lib/agent/client/types";
import AgentMessage from "./AgentMessage";
import AgentSuggestions from "./AgentSuggestions";

function Thinking() {
  return (
    <div className="flex gap-2.5" role="status" aria-live="polite">
      <div
        aria-hidden="true"
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-green-500/30 bg-green-500/10 text-[13px] text-green-400"
      >
        ✦
      </div>

      <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md border border-[#222] bg-[#141414] px-4 py-3">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-green-500/70"
              // Staggered so the three dots read as motion, not as a stalled
              // loading bar. Values are inline because Tailwind has no utility
              // for a per-element animation delay.
              style={{ animationDelay: `${index * 140}ms` }}
            />
          ))}
        </span>

        <span className="text-[12.5px] text-[#999]">
          StockSphere AI is thinking...
        </span>
      </div>
    </div>
  );
}

function FailureNotice({
  failure,
  onRetry,
}: {
  failure: ChatFailure;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-500/25 bg-red-500/[0.07] px-3.5 py-3"
    >
      <p className="text-[12.5px] leading-relaxed text-red-200">
        {failure.message}
      </p>

      {failure.code === "SIGNED_OUT" ? (
        <Link
          href="/login"
          className="mt-2 inline-block rounded-lg bg-[#22c55e] px-2.5 py-1 text-[11.5px] font-semibold text-black transition hover:bg-[#4ade80] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e]/50"
        >
          Sign in
        </Link>
      ) : (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11.5px] font-semibold text-red-300 transition hover:border-red-400/50 hover:bg-red-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export default function AgentMessages({
  messages,
  isSending,
  failure,
  symbol,
  onSelect,
  onRetry,
  onConsent,
  workspace = false,
  disabled = false,
}: {
  messages: ChatMessage[];
  isSending: boolean;
  failure: ChatFailure | null;
  symbol: string | null;
  onSelect: (question: string) => void;
  onRetry: () => void;
  onConsent: (allow: boolean) => void;
  workspace?: boolean;
  disabled?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the newest turn in view as the conversation grows.
  useEffect(() => {
    const pane = scrollRef.current;
    if (pane) pane.scrollTop = messages.length ? pane.scrollHeight : 0;
  }, [messages, isSending, failure]);

  const isEmpty = messages.length === 0;

  return (
    <div
      ref={scrollRef}
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-4 ${workspace ? "sm:px-8 sm:py-6" : ""}`}
    >
      {isEmpty ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-400/20 bg-linear-to-br from-emerald-400/10 to-transparent p-4">
            <p className="text-lg font-semibold tracking-tight text-white">
              Ask about{" "}
              <span className="text-green-400">{symbol ?? "any stock"}</span>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-gray-300">
              Explore returns, risks and recent news. Choose a question below
              to send it, or write your own. Prices may be delayed.
            </p>
          </div>

          <AgentSuggestions
            symbol={symbol}
            onSelect={onSelect}
            disabled={isSending || disabled}
            workspace={workspace}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {messages.map((message, index) => (
            <AgentMessage
              key={message.id}
              message={message}
              onConsent={index === messages.length - 1 && !isSending ? onConsent : undefined}
            />
          ))}

          {isSending && <Thinking />}
        </div>
      )}

      {failure && (
        <div className="mt-4">
          <FailureNotice failure={failure} onRetry={onRetry} />
        </div>
      )}
    </div>
  );
}
