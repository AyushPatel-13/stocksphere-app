"use client";

import { useEffect, useState } from "react";
import { useMarketCalendar } from "@/lib/client/useMarketCalendar";
import { quoteFreshness, FRESHNESS_LABELS } from "@/lib/markets/quoteFreshness";
import type { Market } from "@/lib/markets/session";

/** For equity-market prices and non-equity data without a known session.
 * Chart candles aren't a last-trade quote: use the caller's explicit label.
 */
export default function QuoteFreshness({ source, timestamp, market, history = false }: {
  source?: string; timestamp?: string | null; market?: Market; history?: boolean;
}) {
  const calendar = useMarketCalendar();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);
  // Alpha Vantage's trading date is normalized to midnight; do not invent an intraday time.
  const precise = source !== "Alpha Vantage" && timestamp && /T\d{2}:\d{2}/.test(timestamp);
  const at = precise ? Date.parse(timestamp ?? "") : NaN;
  const valid = Number.isFinite(at) && (now === null || at <= now + 60_000);
  const freshness = !history && market && now !== null ? quoteFreshness(valid ? timestamp ?? undefined : undefined, market, now, calendar) : null;
  const stamp = valid ? new Intl.DateTimeFormat("en-GB", {
    timeZone: market === "IN" ? "Asia/Kolkata" : market === "US" ? "America/New_York" : "UTC",
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
  }).format(at) : null;
  return (
    <div className="mt-2 space-y-0.5 text-xs text-gray-400">
      {freshness && <p className={freshness === "may_be_stale" ? "text-amber-300" : undefined}>{FRESHNESS_LABELS[freshness]}</p>}
      <p>{source ?? "Source unknown"}{stamp ? ` · ${history ? "Last chart bar: " : ""}${stamp} ${market === "IN" ? "IST" : market === "US" ? "ET" : "UTC"}` : " · time unknown"}</p>
    </div>
  );
}
