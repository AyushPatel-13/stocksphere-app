import { NextResponse } from "next/server";

import { providerObservations } from "@/lib/utils/providerObservations";
import { getEquityHealth } from "@/lib/services/equityHealth";
import { getHealth } from "@/lib/services/health";

/**
 * GET /api/health
 *
 * 200 when every dependency checked is working, 503 otherwise, so an uptime
 * monitor can watch it without parsing. Today that is the Upstox token, which
 * expires daily. The passive observations below are informational: a failed lookup is not necessarily an outage.
 */
export async function GET(_request?: Request, _context?: unknown, load: typeof getHealth = getHealth, probe: typeof getEquityHealth = getEquityHealth) {
  const [health, equityProbe] = await Promise.all([load(), probe()]);
  return NextResponse.json(
    { success: health.upstox.status === "ok", ...health, equityProbe, marketQuotes: { scope: "server_instance", providers: providerObservations.snapshot(), quoteOperationLatency: providerObservations.latencySnapshot(), sharedQuotaEnabled: process.env.MARKET_SHARED_QUOTA_ENABLED === "true" } },
    { status: health.upstox.status === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
