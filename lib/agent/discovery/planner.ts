import { type LLMMessage, type LLMCompletionResult } from "../types";
import { type ResearchReport, type Lens, validateClaimOrder } from "./research";

export type PlannerResult = { source: "verified-model-order" | "deterministic"; claimIds: string[] };
export type PlannerCompletion = (messages: LLMMessage[]) => Promise<LLMCompletionResult>;

/** Provider-neutral model adapter. Only synthetic claims enter the prompt.
 * No account data, custom text, tools, external market data, or raw output
 * leaves the server. All claims MUST survive exact-set validation. */
export async function planResearch(report: ResearchReport, lens: Lens, complete: PlannerCompletion): Promise<PlannerResult> {
  const fallback: PlannerResult = { source: "deterministic", claimIds: report.claims.map(c => c.id) };
  if (!report.eligible || !report.claims.length || report.known === 0) return fallback;
  try {
    const answer = await complete([
      { role: "system", content: "Order the supplied fictional-company evidence IDs by relevance to the requested research lens. Return only JSON with exactly one key claimIds, an array containing every supplied ID exactly once. Do not add facts, explanations, predictions, recommendations, or omit unfavorable or missing evidence." },
      { role: "user", content: JSON.stringify({ lens, claims: report.claims.map(({ id, kind, metric, text }) => ({ id, kind, metric, text })) }) },
    ]);
    if (answer.toolCalls?.length) return fallback;
    const ids = validateClaimOrder(answer.content, report);
    return ids ? { source: "verified-model-order", claimIds: ids } : fallback;
  } catch { return fallback; }
}
