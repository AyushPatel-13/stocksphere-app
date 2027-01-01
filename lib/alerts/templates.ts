import { checkAlertInput, conditionInfo, describeAlert, isNseAlertSymbol, type AlertAssetType, type AlertCondition, type AlertInput } from "./rules";

/** Illustrative, editable thresholds, not price predictions or recommendations. */
export type AlertTemplate = { label: string; condition: AlertCondition; threshold: string };

export function alertTemplates(smart: boolean): AlertTemplate[] {
  return [
    { label: "Session gain · 3%", condition: "day_up", threshold: "3" },
    { label: "Session loss · 3%", condition: "day_down", threshold: "3" },
    ...(smart ? [
      { label: "Either direction · 5%", condition: "move_pct" as const, threshold: "5" },
      { label: "New 52-week high", condition: "high_52w" as const, threshold: "" },
      { label: "New 52-week low", condition: "low_52w" as const, threshold: "" },
    ] : []),
  ];
}

export function alertPreview(input: Parameters<typeof checkAlertInput>[0]): string | null {
  const checked = checkAlertInput(input);
  if (!checked.ok) return null;
  const rule = checked.value;
  const repeat = rule.repeatMode === "every_session" ? "At most once per session." : "Fires once.";
  return `${describeAlert(rule)}. ${repeat}`;
}

export function isDuplicateAlert(input: AlertInput, existing: (AlertInput & { status: string })[]): boolean {
  return existing.some((alert) =>
    alert.status === "active" &&
    alert.assetType === input.assetType &&
    alert.symbol === input.symbol &&
    alert.condition === input.condition &&
    alert.threshold === input.threshold &&
    alert.referencePrice === input.referencePrice &&
    alert.repeatMode === input.repeatMode
  );
}

export function availableAlertCondition(condition: AlertCondition, assetType: AlertAssetType, smart: boolean, symbol?: string): boolean {
  const info = conditionInfo(condition);
  return (smart || !info.smart) && info.assets.includes(assetType) && (condition !== "fo_ban" || symbol === undefined || isNseAlertSymbol(symbol));
}

/** A chart candle is an observed reference, not a real-time quote. */
export function observedPrice(candle: unknown, source: unknown, now: number): { price: number; at: number; source: "Yahoo" | "Upstox" } | null {
  if (!candle || typeof candle !== "object" || (source !== "Yahoo" && source !== "Upstox")) return null;
  const { c, t } = candle as { c?: unknown; t?: unknown };
  if (typeof c !== "number" || !Number.isFinite(c) || c <= 0 || typeof t !== "number" || !Number.isFinite(t) || t <= 0 || t > now) return null;
  return { price: c, at: t, source };
}
