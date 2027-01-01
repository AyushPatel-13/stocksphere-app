/** Explicit workflows, using the same message contract as the ordinary chat. */
export const RESEARCH_MODES = [
  { id: "research", label: "Company research" },
  { id: "statements", label: "Financial statements" },
  { id: "compare", label: "Compare companies" },
  { id: "debate", label: "Bull vs bear" },
  { id: "move", label: "Explain price move" },
  { id: "portfolio", label: "Portfolio review" },
  { id: "watchlist", label: "My watchlist briefing" },
] as const;

export type ResearchMode = (typeof RESEARCH_MODES)[number]["id"];
export const MAX_SUBJECT_LENGTH = 60;

export function researchPrompt(mode: ResearchMode, first: string, second = ""): string | null {
  if (mode === "portfolio") return "Analyze my portfolio";
  if (mode === "watchlist") return "Brief me on my watchlist";
  const subject = first.trim();
  const other = second.trim();
  if (!subject || subject.length > MAX_SUBJECT_LENGTH || /[\r\n]/.test(subject)) return null;
  switch (mode) {
    case "research": return `Research ${subject}`;
    case "statements": return `Show reported financial statements for ${subject}`;
    case "compare":
      if (!other || other.length > MAX_SUBJECT_LENGTH || /[\r\n]/.test(other) || subject.toLowerCase() === other.toLowerCase()) return null;
      return `Compare ${subject} and ${other}`;
    case "debate": return `Debate the bull and bear case for ${subject}`;
    case "move": return `Why did ${subject} move?`;
  }
}
