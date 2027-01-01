// Public contract for POST /api/agent.
// These types describe what crosses the HTTP boundary, not internal
// orchestration details (see lib/agent/types.ts for those).

export type AgentMessageRole = "user" | "assistant";

export interface AgentMessage {
  role: AgentMessageRole;
  content: string;
}

export type PersonalContext = "portfolio" | "watchlist";

export interface AgentRequest {
  message: string;
  conversationId?: string;
  history?: AgentMessage[];
  /**
   * The member has agreed, for this request only, that a portfolio review may send
   * their holdings to the AI provider. Without it the server reads nothing.
   */
  portfolioConsent?: boolean;
  watchlistConsent?: boolean;
}

export interface AgentToolCallTrace {
  tool: string;
  input: Record<string, unknown>;
  ok: boolean;
  source: string;
}

/**
 * A page or source to open, built by the server from what actually ran
 * (lib/agent/navigation.ts). Re-checked by the panel before rendering.
 */
export interface AgentLink {
  label: string;
  href: string;
  kind: "internal" | "external";
  note?: string;
  primary?: boolean;
}

export interface AgentResponse {
  answer: string;
  toolCalls: AgentToolCallTrace[];
  sources: string[];
  /** StockSphere pages and official sources relevant to the answer. */
  links?: AgentLink[];
  warnings: string[];
  conversationId: string;
  /**
   * Set instead of an answer to the question: the member must agree before
   * their own data is used. Nothing was read and no AI call was made.
   */
  needsConsent?: PersonalContext;
  /** Private result: never replay its transcript in a later model request. */
  personalContext?: PersonalContext;
}

/** What the member is told before a portfolio review: what is sent, to whom, and what isn't. */
export const PORTFOLIO_CONSENT_NOTICE =
  "To review your portfolio, StockSphere sends your holdings (symbols, quantities, buy prices and calculated values) and virtual trading account summary to our AI provider to write the answer. Symbols may be sent to market data providers for quotes. Configured AI providers may include Google Gemini, Groq, OpenRouter and its model providers, Anthropic, OpenAI or xAI. Your name, email, sign-in token and brokerage credentials are not included in the retrieved data. Nothing is sent unless you allow it. Approval applies only to this review. The private result is not reused in later chat history.";

export const WATCHLIST_CONSENT_NOTICE =
  "For this briefing, StockSphere reads up to 100 entries from your saved watchlists and looks up at most 6 distinct listings. Their symbols go to market data providers for quotes; symbols and retrieved quote data go to our configured AI providers (Google Gemini, Groq, OpenRouter and its model providers, Anthropic, OpenAI or xAI). No list names, holdings, quantities, trade history, sign-in token or email are included in the retrieved data. Approval is for this briefing only. Private results are not reused in later chat history.";

export type AgentErrorCode =
  | "INVALID_REQUEST"
  | "SIGNED_OUT"
  | "RATE_LIMITED"
  | "LLM_ERROR"
  | "INTERNAL_ERROR";

export interface AgentErrorResponse {
  error: string;
  code: AgentErrorCode;
}
