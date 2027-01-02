import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isCronAuthorized } from "../utils/cronAuth";
import { parseIntradayFixtures } from "./intraday";
import { runIntradayDelivery, type DeliveryStore, type CommitResult } from "./delivery";
import { batchedQuotes, type QuoteSource } from "./service";

type DeliveryConfig = {
  deployment?: string; enabled?: string; secret?: string;
  url?: string; key?: string; testUser?: string;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = new Set<CommitResult>(["delivered", "recorded", "checked", "duplicate", "changed", "lease_lost", "invalid"]);
const reply = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export function stagingStore(client: SupabaseClient, testUser: string, clock = Date.now): DeliveryStore {
  return {
    async claim() {
      const { data, error } = await client.rpc("intraday_stage_claim", { p_user: testUser });
      if (error) throw Error("Staging claim failed");
      if (data === null) return null;
      if (typeof data?.token !== "string" || !uuid.test(data.token) || !Array.isArray(data.rows) || data.rows.length > 100) throw Error("Invalid staging claim");
      const token = data.token;
      // DB rows are a snapshot; discard invalid rows, never invent data.
      const rules = data.rows.flatMap((raw: unknown) => {
        if (!raw || typeof raw !== "object") return [];
        const row = raw as Record<string, unknown>;
        const revision = Number(row.intraday_revision);
        if (typeof row.id !== "string" || !uuid.test(row.id) || !Number.isSafeInteger(revision) || revision < 0) return [];
        const timestamp = (v: unknown) => v == null ? null : Date.parse(String(v));
        const result = parseIntradayFixtures({ rules: [{
          assetType: row.asset_type, symbol: row.symbol, condition: row.condition, threshold: row.threshold === null ? null : Number(row.threshold),
          referencePrice: row.reference_price === null ? null : Number(row.reference_price), repeatMode: row.repeat_mode,
          createdAt: timestamp(row.created_at), lastCheckedAt: timestamp(row.last_checked_at), lastFiredQuoteTime: timestamp(row.fired_quote_time),
        }]}, clock());
        return result ? [{ alertId: row.id, revision, fixture: result[0] }] : [];
      });
      return { token, rules };
    },
    async commit(token, item) {
      const { data, error } = await client.rpc("intraday_stage_commit", {
        p_token: token, p_alert: item.alertId, p_revision: item.revision,
        p_quote_time: item.quoteTime, p_price: item.price, p_change: item.changePercent,
        p_currency: item.currency, p_source: item.source, p_session: item.sessionKey,
        p_title: item.title, p_body: item.body, p_link: item.link,
      });
      if (error || !statuses.has(data)) throw Error("Staging commit failed");
      return data as CommitResult;
    },
    async release(token) {
      const { error } = await client.rpc("intraday_stage_release", { p_token: token });
      if (error) throw Error("Staging release failed; lease expires automatically");
    },
  };
}

/** All production deployments fail closed, including accidental flags. The DB
 * must have a separately allowlisted test account. Never fall back to app DB credentials. */
export async function handleStagingDelivery(
  request: Request, config: DeliveryConfig,
  makeStore: (url: string, key: string, user: string) => DeliveryStore = (url, key, user) =>
    stagingStore(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }), user),
  quotes: QuoteSource = batchedQuotes,
  clock = Date.now
): Promise<Response> {
  if (config.deployment !== "preview" || config.enabled !== "true" || !config.secret || !config.url || !config.key || !config.testUser || !uuid.test(config.testUser)) {
    return reply({ success: false, code: "DISABLED" }, 404);
  }
  if (!isCronAuthorized(request.headers.get("authorization"), config.secret)) return reply({ success: false, code: "UNAUTHORIZED" }, 401);
  // No user-provided parameters: the operator preconfigures one test account.
  if (request.body !== null) return reply({ success: false, code: "NO_BODY_ALLOWED" }, 400);
  try {
    const result = await runIntradayDelivery(makeStore(config.url, config.key, config.testUser), quotes, clock);
    return reply({ success: true, mode: "staging-test-delivery", ...result });
  } catch {
    return reply({ success: false, code: "STAGING_DELIVERY_FAILED" }, 503);
  }
}
