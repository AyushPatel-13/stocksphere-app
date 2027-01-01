"use client";

import { useEffect, useRef } from "react";

import type { UseAgentChat } from "@/lib/agent/client/useAgentChat";
import AgentHeader from "./AgentHeader";
import AgentInput from "./AgentInput";
import AgentMessages from "./AgentMessages";

/**
 * The conversation panel.
 *
 * Rendered as a right-hand sheet rather than a modal: the stock page stays
 * visible and usable beside it, which is the point — the user is asking about
 * what is on the page. After the first open it stays mounted and slides out of view when closed,
 * so the transcript survives a close/reopen and the slide animates in both
 * directions. While closed it is `inert`, which keeps it out of the tab order
 * and the accessibility tree without a focus trap, so keyboard users are never
 * stranded inside a panel they cannot see.
 */
export default function AgentPanel({
  open,
  onClose,
  symbol,
  chat,
}: {
  open: boolean;
  onClose: () => void;
  symbol: string | null;
  chat: UseAgentChat;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const { messages, isSending, failure, inputLimit, send, retry, reset, answerConsent } = chat;

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  // Keep keyboard focus in the open panel without summoning the phone keyboard.
  useEffect(() => {
    if (!open) return;

    const trigger = document.activeElement;
    const id = window.setTimeout(() => {
      // On touch screens an unsolicited keyboard obscures the research.
      if (window.matchMedia("(pointer: coarse)").matches) {
        panelRef.current?.focus({ preventScroll: true });
      } else {
        document.getElementById("agent-input")?.focus();
      }
    }, 50);

    return () => {
      window.clearTimeout(id);
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <aside
      ref={panelRef}
      aria-label="StockSphere AI assistant"
      tabIndex={-1}
      aria-hidden={!open}
      inert={!open}
      className={[
        "fixed right-0 top-0 z-[100] flex h-dvh w-full max-w-full flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]",
        "border-l border-[#222] bg-[#0a0a0a] shadow-2xl md:w-[440px]",
        "motion-reduce:transition-none transition-transform duration-300 ease-out will-change-transform",
        open ? "translate-x-0" : "translate-x-full",
      ].join(" ")}
    >
      <AgentHeader
        symbol={symbol}
        isSending={isSending}
        canReset={messages.length > 0}
        onReset={reset}
        onClose={onClose}
      />

      <AgentMessages
        messages={messages}
        isSending={isSending}
        failure={failure}
        symbol={symbol}
        onSelect={send}
        onRetry={retry}
        onConsent={answerConsent}
      />

      <AgentInput
        symbol={symbol}
        onSend={send}
        // The busy state is carried by the send button, not by disabling the
        // composer. A disabled textarea drops focus to <body> the moment a
        // question is sent — a keyboard user had to Tab back in after every
        // answer. The composer stays focusable and typeable while the Agent
        // works; AgentInput.submit() already refuses to send while `busy`, so a
        // second question typed now is kept until the first answer lands.
        busy={isSending}
        maxLength={inputLimit}
      />
    </aside>
  );
}
