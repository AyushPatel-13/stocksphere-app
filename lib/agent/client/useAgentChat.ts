"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/lib/supabase";
import type { AgentMessage, PersonalContext } from "@/lib/types/agent";
import { buildPublicHistory, composeMessage, maxQuestionLength } from "./contract";
import { AgentRequestError, sendAgentMessage } from "./request";
import type { ChatFailure, ChatMessage } from "./types";

let messageCounter = 0;

function nextId(role: string): string {
  messageCounter += 1;
  return `${role}-${messageCounter}`;
}

export interface UseAgentChatOptions {
  /** Canonical symbol of the stock page the panel was opened from, if any. */
  symbol?: string | null;
  /** Injected for tests; production always uses the real endpoint. */
  send?: typeof sendAgentMessage;
}

export interface UseAgentChat {
  messages: ChatMessage[];
  isSending: boolean;
  failure: ChatFailure | null;
  inputLimit: number;
  send: (text: string) => void;
  retry: () => void;
  reset: () => void;
  /** Answer the portfolio notice: allow re-asks the question with consent; decline leaves a note. */
  answerConsent: (allow: boolean) => void;
}

/**
 * Conversation state for the agent panel.
 *
 * Holds the transcript, the in-flight flag and the last failure. The transcript
 * lives here rather than inside the panel so it survives the panel being closed
 * and reopened, and so a re-render of the stock page's other data cannot touch
 * it — the agent's state is isolated from the page around it.
 *
 * Every turn goes to the existing POST /api/agent; nothing here re-implements
 * the orchestrator, and no provider is called from the browser.
 */
export function useAgentChat({
  symbol,
  send: sendTurn = sendAgentMessage,
}: UseAgentChatOptions = {}): UseAgentChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);

  // The server issues the conversation id on the first response and it is
  // echoed back on every later turn, so the agent keeps one thread.
  const conversationId = useRef<string | undefined>(undefined);
  // Guards against a second send while the first is in flight — the button is
  // disabled, but Enter is not the only way in, and the agent's rate limit is
  // low enough that a double-submit is worth preventing at the source.
  const inFlight = useRef(false);
  // Mirrors `messages` for the async send, which must not read a stale closure.
  const transcript = useRef<ChatMessage[]>([]);

  // Permission is tied to the account that received the notice, not the device.
  const owner = useRef<string | null | undefined>(undefined);
  const epoch = useRef(0);
  const pendingConsent = useRef<{ scope: PersonalContext; userId: string } | null>(null);
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (owner.current !== undefined && owner.current !== next) {
        epoch.current += 1;
        pendingConsent.current = null;
        transcript.current = [];
        conversationId.current = undefined;
        setMessages([]);
        setFailure(null);
      }
      owner.current = next;
    });
    return () => subscription.unsubscribe();
  }, []);

  const runTurn = useCallback(
    async (text: string, consent?: { scope: PersonalContext; userId: string }) => {
      const question = text.trim();
      if (!question || inFlight.current) return;

      const turnEpoch = epoch.current;
      pendingConsent.current = null;
      inFlight.current = true;
      setIsSending(true);
      setFailure(null);

      const wire = composeMessage(question, symbol);

      const userTurn: ChatMessage = {
        id: nextId("user"),
        role: "user",
        content: question,
        wire,
        ...(consent ? { privateContext: consent.scope } : {}),
      };

      const priorTurns = transcript.current;
      transcript.current = [...priorTurns, userTurn];
      setMessages(transcript.current);

      // Private reviews are isolated. Only fresh public turns may be replayed.
      const history: AgentMessage[] = consent ? [] : buildPublicHistory(priorTurns);

      try {
        // The server only answers signed-in members; it reads who is asking
        // from this token, never from the request body.
        const { data: auth } = await supabase.auth.getSession();
        const userId = auth.session?.user.id ?? null;
        if (epoch.current !== turnEpoch) return;
        if (owner.current !== undefined && owner.current !== userId) {
          transcript.current = [];
          conversationId.current = undefined;
          setMessages([]);
          owner.current = userId;
          return;
        }
        owner.current = userId;
        if (consent && consent.userId !== userId) return;
        const response = await sendTurn(
          {
            message: wire,
            ...(!consent && history.length > 0 && conversationId.current
              ? { conversationId: conversationId.current }
              : {}),
            ...(history.length > 0 ? { history } : {}),
            ...(consent?.scope === "portfolio" ? { portfolioConsent: true } : {}),
            ...(consent?.scope === "watchlist" ? { watchlistConsent: true } : {}),
          },
          undefined,
          undefined,
          auth.session?.access_token ?? null
        );

        if (epoch.current !== turnEpoch) return;
        conversationId.current = response.conversationId;
        const privateContext = response.personalContext ?? response.needsConsent ?? consent?.scope;
        if (response.needsConsent && userId) pendingConsent.current = { scope: response.needsConsent, userId };

        // Keep the turn, flag the ones that had nothing to give, then add the
        // answer.
        transcript.current = [
          ...transcript.current,
          {
            id: nextId("assistant"),
            role: "assistant",
            content: response.answer,
            sources: response.sources,
            links: response.links,
            warnings: response.warnings,
            tools: response.toolCalls.map((call) => call.tool),
            ...(response.needsConsent ? { consent: response.needsConsent } : {}),
            ...(privateContext ? { privateContext } : {}),
          },
        ];
        setMessages(transcript.current);
      } catch (error) {
        if (epoch.current !== turnEpoch) return;
        const code =
          error instanceof AgentRequestError ? error.code : "INTERNAL_ERROR";
        const message =
          error instanceof AgentRequestError
            ? error.message
            : "Something went wrong while contacting StockSphere AI. Please try again.";

        // Developer-facing detail only; the panel renders `message`.
        console.error("StockSphere AI request failed:", code, error);

        // The failed question stays in the transcript with a marker so the user
        // can see what did not get through and retry it, rather than watching
        // it vanish.
        transcript.current = transcript.current.map((turn) =>
          turn.id === userTurn.id ? { ...turn, failed: true } : turn
        );
        setMessages(transcript.current);
        setFailure({ code, message });
      } finally {
        inFlight.current = false;
        setIsSending(false);
      }
    },
    [symbol, sendTurn]
  );

  const send = useCallback(
    (text: string) => {
      void runTurn(text);
    },
    [runTurn]
  );

  /**
   * Re-send the most recent question that failed. The failed turn is dropped
   * first so the retry does not appear twice in the transcript or in history.
   */
  const retry = useCallback(() => {
    if (inFlight.current) return;

    const last = transcript.current[transcript.current.length - 1];
    if (!last || last.role !== "user" || !last.failed) return;

    transcript.current = transcript.current.slice(0, -1);
    setMessages(transcript.current);
    void runTurn(last.content);
  }, [runTurn]);

  const answerConsent = useCallback(
    (allow: boolean) => {
      if (inFlight.current) return;
      const turns = transcript.current;
      const notice = turns[turns.length - 1];
      const question = turns[turns.length - 2];
      const permission = pendingConsent.current;
      if (!notice?.consent || question?.role !== "user" || !permission || permission.scope !== notice.consent) return;
      pendingConsent.current = null;

      if (!allow) {
        transcript.current = [
          ...turns.slice(0, -1),
          { id: nextId("assistant"), role: "assistant", privateContext: permission.scope, content: "No problem. Your saved data was not read or sent. You can still ask about individual stocks." },
        ];
        setMessages(transcript.current);
        return;
      }

      // Drop the question and the notice, then ask again; the question reappears once.
      transcript.current = turns.slice(0, -2);
      setMessages(transcript.current);
      void runTurn(question.content, permission);
    },
    [runTurn]
  );

  const reset = useCallback(() => {
    if (inFlight.current) return;

    pendingConsent.current = null;
    transcript.current = [];
    conversationId.current = undefined;
    setMessages([]);
    setFailure(null);
  }, []);

  return {
    messages,
    isSending,
    failure,
    inputLimit: maxQuestionLength(symbol),
    send,
    retry,
    reset,
    answerConsent,
  };
}
