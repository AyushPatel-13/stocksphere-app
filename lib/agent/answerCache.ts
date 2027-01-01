import type { AgentResponse } from "@/lib/types/agent";
import type { Workflow } from "./workflows/detect";

/**
 * Short-lived cache of complete stand-alone answers, scoped to the verified member
 * and the selected workflow. Exact wording is intentional: punctuation, signs
 * and comparison operators are meaningful in financial questions.
 *
 * Only clean answers are kept. Portfolio answers are never cached, and a cached
 * response must not carry a conversation identifier into a new conversation.
 * Per server instance, with a bounded size.
 */

export const ANSWER_TTL_MS = 2 * 60_000;
const MAX_ENTRIES = 200;

export type AnswerCacheInput = {
  userId: string;
  message: string;
  workflow: Workflow | null;
};

export function normaliseQuestion(message: string): string {
  return message.trim();
}

function cacheKey(input: AnswerCacheInput): string | null {
  const { userId, message, workflow } = input;
  if (!userId || !message.trim() || (workflow?.type === "portfolio" || workflow?.type === "watchlist")) return null;

  // A tuple avoids ambiguous delimiters and dependence on object property order.
  const selection = !workflow ? null : workflow.type === "compare"
    ? [workflow.type, ...workflow.queries]
    : [workflow.type, "query" in workflow ? workflow.query : null];
  return JSON.stringify([userId, normaliseQuestion(message), selection]);
}

export function createAnswerCache(now: () => number = Date.now) {
  const entries = new Map<string, { at: number; response: AgentResponse }>();

  return {
    get(input: AnswerCacheInput): AgentResponse | null {
      const key = cacheKey(input);
      if (key === null) return null;
      const hit = entries.get(key);
      if (!hit) return null;
      if (now() - hit.at >= ANSWER_TTL_MS) {
        entries.delete(key);
        return null;
      }
      return hit.response;
    },

    set(input: AnswerCacheInput, response: AgentResponse): void {
      const key = cacheKey(input);
      if (key === null || response.needsConsent || response.personalContext || response.warnings.length > 0 || !response.answer.trim()) return;
      if (!entries.has(key) && entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
      entries.set(key, { at: now(), response });
    },
  };
}

export const answerCache = createAnswerCache();
