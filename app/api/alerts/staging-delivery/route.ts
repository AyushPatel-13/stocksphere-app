import { handleStagingDelivery } from "@/lib/alerts/stagingDelivery";

export async function POST(request: Request) {
  return handleStagingDelivery(request, {
    deployment: process.env.VERCEL_ENV,
    enabled: process.env.ALERTS_STAGING_DELIVERY_ENABLED,
    secret: process.env.ALERTS_STAGING_DELIVERY_SECRET,
    url: process.env.ALERTS_STAGING_SUPABASE_URL,
    key: process.env.ALERTS_STAGING_SUPABASE_SERVICE_KEY,
    testUser: process.env.ALERTS_STAGING_TEST_USER,
  });
}
