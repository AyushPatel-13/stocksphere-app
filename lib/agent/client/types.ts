import type { AgentLink, PersonalContext } from "@/lib/types/agent";
import type { AgentClientErrorCode } from "./request";

/**
 * One turn in the panel.
 *
 * `content` is what the user sees. For a user turn `wire` is what was actually
 * sent — the question with the stock context line prepended — kept separately
 * so the injected context is never shown back to the user as if they had typed
 * it, while the transcript sent to the agent still carries it.
 */
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  wire?: string;
  /** From AgentResponse — real provenance, never fabricated in the UI. */
  sources?: string[];
  /** Pages and official sources from the server; re-checked before rendering. */
  links?: AgentLink[];
  warnings?: string[];
  tools?: string[];
  /** Set on the notice shown before the member's own data is used; the panel offers Allow / Not now. */
  consent?: PersonalContext;
  /** Do not replay this turn or earlier context to any later model. */
  privateContext?: PersonalContext;
  /** Set on a user turn whose request failed, so the panel can offer a retry. */
  failed?: boolean;
}

export interface ChatFailure {
  code: AgentClientErrorCode;
  message: string;
}
