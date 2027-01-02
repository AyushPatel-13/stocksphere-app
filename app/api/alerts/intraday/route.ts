import { handleIntradayShadow } from "@/lib/alerts/intradayRoute";

/** Manual staging-only shadow run. Not a scheduler or an alert delivery endpoint. */
export async function POST(request: Request) {
  return handleIntradayShadow(request, {
    deployment: process.env.VERCEL_ENV,
    enabled: process.env.ALERTS_INTRADAY_SHADOW_ENABLED,
    secret: process.env.ALERTS_INTRADAY_SHADOW_SECRET,
  });
}
