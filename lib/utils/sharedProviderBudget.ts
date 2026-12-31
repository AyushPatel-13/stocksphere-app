import { getAdminClient } from "../supabase/server";

export type BudgetProvider = "twelve_data" | "alpha_vantage";
export type SharedBudgetLookup = (provider: BudgetProvider) => Promise<boolean>;

/** Optional migration-backed quota. If enabled, an unavailable gate must not spend credits. */
export async function takeSharedProviderSlot(
  provider: BudgetProvider,
  enabled = process.env.MARKET_SHARED_QUOTA_ENABLED === "true",
  lookup: SharedBudgetLookup = lookupSharedSlot
): Promise<boolean> {
  if (!enabled) return true;
  try { return (await lookup(provider)) === true; }
  catch { return false; }
}

async function lookupSharedSlot(provider: BudgetProvider): Promise<boolean> {
  const admin = getAdminClient();
  if (!admin) return false;
  const { data, error } = await admin.rpc("market_take_provider_slot", { p_provider: provider })
    .abortSignal(AbortSignal.timeout(2_000));
  return !error && data === true;
}
