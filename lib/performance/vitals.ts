// Deliberately coarse labels: never send URLs, user IDs, symbols, or tokens.
export const VITAL_NAMES = ["LCP", "CLS", "INP", "FCP", "TTFB"] as const;
export const PAGE_GROUPS = ["home", "research", "stock", "markets", "portfolio", "watchlist", "community", "other"] as const;
export type VitalName = typeof VITAL_NAMES[number];
export type PageGroup = typeof PAGE_GROUPS[number];
export type VitalReport = { name: VitalName; value: number; page: PageGroup };

export function pageGroup(pathname: string): PageGroup {
  if (pathname === "/") return "home";
  const root = pathname.split("/")[1];
  if (root === "stock" || root === "research" || root === "portfolio" || root === "watchlist" || root === "community") return root;
  if (["explore", "indices", "etfs", "crypto", "bonds", "commodities", "heatmap", "screener"].includes(root)) return "markets";
  return "other";
}

/** Reconstruct an allowlisted payload; reject all extra input rather than log it. */
export function parseVital(input: unknown): VitalReport | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  if (Object.keys(record).length !== 3) return null;
  const { name, value, page } = record;
  if (!VITAL_NAMES.includes(name as VitalName) || !PAGE_GROUPS.includes(page as PageGroup) ||
      typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
      value > (name === "CLS" ? 100 : 300_000)) return null;
  return { name: name as VitalName, page: page as PageGroup, value: name === "CLS" ? Math.round(value * 1000) / 1000 : Math.round(value) };
}
