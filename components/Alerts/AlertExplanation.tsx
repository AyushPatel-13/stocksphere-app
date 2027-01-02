"use client";

import { useEffect, useState } from "react";
import { latestAlertEvent, type PriceAlert } from "@/lib/alerts/client";
import { evidenceSummary, publicAlertQuestion, type AlertEventEvidence } from "@/lib/alerts/explanation";
import { useAgentChat } from "@/lib/agent/client/useAgentChat";
import AgentMessages from "@/components/Agent/AgentMessages";
import { supabase } from "@/lib/supabase";
import { useSignedIn } from "@/lib/client/useSignedIn";

export default function AlertExplanation({ alert, onClose }: { alert: PriceAlert; onClose: () => void }) {
  const [event, setEvent] = useState<AlertEventEvidence | null | "loading" | "error">("loading");
  const signedIn = useSignedIn();
  const chat = useAgentChat({ symbol: null });
  useEffect(() => {
    let active = true;
    let owner: string | null | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (owner !== undefined && owner !== next) {
        active = false;
        setEvent(null);
      }
      owner = next;
    });
    latestAlertEvent(alert.id).then(value => { if (active) setEvent(value); }).catch(() => { if (active) setEvent("error"); });
    return () => { active = false; subscription.unsubscribe(); };
  }, [alert.id]);
  const detail = event && typeof event !== "string" ? evidenceSummary(alert.condition, event) : null;
  const prompt = event && typeof event !== "string" ? publicAlertQuestion(alert.assetType, alert.symbol, event) : null;

  return (
    <section className="mx-4 my-4 min-w-0 rounded-xl border border-emerald-400/20 bg-[#101714] p-4" aria-label="Alert explanation">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-emerald-300">Why this alert triggered · {alert.symbol}</h3>
        <button type="button" className="rounded px-2 py-1 text-sm text-gray-300" onClick={onClose}>Close</button>
      </div>
      {event === "loading" && <p role="status" className="mt-2 text-sm text-gray-400">Loading recorded evidence…</p>}
      {event === "error" && <p role="alert" className="mt-2 text-sm text-gray-400">The evidence could not be retrieved. Try reopening this panel.</p>}
      {event === null && <p className="mt-2 text-sm text-gray-400">No recorded event is available for this alert. Its historical trigger cannot be verified here.</p>}
      {detail && (
        <>
          <p className="mt-2 text-sm text-gray-300">The checker recorded a firing. These are the stored observations, not a prediction or proof of why the market moved.</p>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-gray-400">Observed price</dt><dd className="text-white">{detail.observed ?? "Unavailable"}</dd></div>
            {detail.matched && <div><dt className="text-xs text-gray-400">Recorded movement</dt><dd className="text-white">{detail.matched}</dd></div>}
            <div><dt className="text-xs text-gray-400">Source</dt><dd className="text-white">{detail.source}</dd></div>
            <div><dt className="text-xs text-gray-400">Quote time (UTC)</dt><dd className="break-words text-white">{detail.quoteTime ?? "Unavailable"}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-gray-400">The rule threshold may have been edited after this event. We do not reconstruct it from the current setting.</p>
        </>
      )}
      {prompt && (
        <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-3">
          <h4 className="text-sm font-semibold text-white">Explore the market context with StockSphere AI</h4>
          <p className="mt-1 text-xs text-gray-400">Optional: clicking sends the public ticker and observation date to the existing research assistant. No alert threshold, note, account ID or portfolio is included. Historical sources may be unavailable.</p>
          <p className="mt-2 break-words text-xs text-gray-300">{prompt}</p>
          {!chat.messages.length && <button type="button" disabled={!signedIn || chat.isSending} onClick={() => chat.send(prompt)} className="mt-3 rounded-lg bg-emerald-400 px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">Ask AI about market context</button>}
          {!!chat.messages.length && <div className="mt-3 flex max-h-[500px] min-h-[180px] min-w-0 flex-col overflow-hidden rounded-lg border border-white/10">
            <AgentMessages messages={chat.messages} isSending={chat.isSending} failure={chat.failure} symbol={null} onSelect={chat.send} onRetry={chat.retry} onConsent={chat.answerConsent} disabled={!signedIn} />
          </div>}
        </div>
      )}
    </section>
  );
}
