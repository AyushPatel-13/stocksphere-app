/** Pure presentation calculations; never extrapolate a missing price. */
export function rangePosition(price: number | null | undefined, low: number | null | undefined, high: number | null | undefined): number | null {
  if (typeof price !== "number" || typeof low !== "number" || typeof high !== "number" ||
      ![price, low, high].every(Number.isFinite) || high <= low || price < low || price > high) return null;
  return (price - low) / (high - low) * 100;
}

export function chartMovement(price: number | null | undefined, base: number | null | undefined, yieldUnit = false) {
  if (typeof price !== "number" || typeof base !== "number" || !Number.isFinite(price) || !Number.isFinite(base)) return null;
  const change = price - base;
  return { change, percent: !yieldUnit && base > 0 ? change / base * 100 : null };
}

/** Only use the provider's session bounds if they contain the displayed bars. */
export function sessionDomain(first: number, last: number, start: number | null, end: number | null): [number, number] {
  if (start !== null && end !== null && Number.isFinite(start) && Number.isFinite(end) && start <= first && end >= last && end > start) return [start, end];
  return [first, Math.max(last, first + 1)];
}

export function axisLabel(timestamp: number, intraday: boolean, indian: boolean): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "";
  const timeZone = indian ? "Asia/Kolkata" : "UTC";
  return intraday
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone });
}
