"use client";

import { useReportWebVitals } from "next/web-vitals";
import { pageGroup, parseVital } from "@/lib/performance/vitals";

// Sample per document, only once per metric; no IDs or persistence.
// The navigation entry labels the original document even if the user has moved.
let sampled: boolean | undefined;
const reported = new Set<string>();
const report: Parameters<typeof useReportWebVitals>[0] = metric => {
  if (typeof window === "undefined" || metric.navigationType === "soft-navigation" || metric.navigationType === "back-forward-cache") return;
  sampled ??= Math.random() < 0.1;
  if (!sampled || reported.has(metric.name)) return;
  const navigation = performance.getEntriesByType("navigation")[0];
  if (!navigation) return;
  let path: string;
  try { path = new URL(navigation.name).pathname; } catch { return; }
  const payload = parseVital({ name: metric.name, value: metric.value, page: pageGroup(path) });
  if (!payload) return;
  reported.add(metric.name);
  // No credentials or full referrer (which can include a stock or OAuth URL).
  void fetch("/api/performance", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload), keepalive: true, credentials: "omit", referrerPolicy: "origin",
  }).catch(() => {});
};

export default function WebVitals() {
  useReportWebVitals(report);
  return null;
}
