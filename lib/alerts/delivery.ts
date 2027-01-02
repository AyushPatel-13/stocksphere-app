import { evaluateIntraday, type IntradayFixture, type IntradayEvaluation } from "./intraday";
import { alertLink, dayKey, notificationBody, type QuoteSource } from "./service";
import { describeAlert } from "./rules";
import { resolveAsset } from "../services/history";

/** A server-owned, claimed rule snapshot. No note or account identity is sent to providers. */
export type ClaimedRule = { alertId: string; revision: number; fixture: IntradayFixture };
export type DeliveryClaim = { token: string; rules: ClaimedRule[] };
export type CommitResult = "delivered" | "recorded" | "checked" | "duplicate" | "changed" | "lease_lost" | "invalid";

export type DeliveryEvidence = {
  alertId: string; revision: number; quoteTime: string; price: number;
  changePercent: number | null; currency: string | null; source: string;
  sessionKey: string; title: string; body: string; link: string;
};

export interface DeliveryStore {
  claim(): Promise<DeliveryClaim | null>;
  commit(token: string, evidence: DeliveryEvidence): Promise<CommitResult>;
  release(token: string): Promise<void>;
}

function toEvidence(claimed: ClaimedRule, result: IntradayEvaluation): DeliveryEvidence {
  const { rule, quote, market } = result;
  const asset = rule.assetType === "ipo" ? null : resolveAsset(rule.assetType, rule.symbol);
  return {
    alertId: claimed.alertId, revision: claimed.revision,
    quoteTime: new Date(quote.quoteTime).toISOString(), price: quote.price,
    changePercent: Number.isFinite(quote.changePercent) ? quote.changePercent : null,
    currency: quote.currency, source: quote.source,
    sessionKey: `${market}:${dayKey(quote.quoteTime, market)}`,
    title: ("Alert: " + describeAlert(rule)).slice(0, 140),
    body: notificationBody(rule.symbol, quote, market, asset?.unit ?? null).slice(0, 500),
    link: alertLink(rule.assetType, rule.symbol),
  };
}

/** One manual staging run; the SQL transaction rechecks the rule and computes its
 * outcome independently. The lease fences overlapping workers, not a process-local lock.
 */
export async function runIntradayDelivery(store: DeliveryStore, quotes: QuoteSource, clock = Date.now) {
  const claim = await store.claim();
  if (!claim) return { busy: true as const };
  try {
    const { report, evidence } = await evaluateIntraday(claim.rules.map(r => r.fixture), quotes, clock);
    const byFixture = new Map(claim.rules.map(r => [r.fixture, r]));
    const outcomes: Record<CommitResult, number> = { delivered: 0, recorded: 0, checked: 0, duplicate: 0, changed: 0, lease_lost: 0, invalid: 0 };
    let failures = 0;
    for (const item of evidence) {
      const claimed = byFixture.get(item.rule)!;
      try {
        const outcome = await store.commit(claim.token, toEvidence(claimed, item));
        outcomes[outcome]++;
        if (outcome === "lease_lost") break;
      } catch {
        // Transaction rolled back or response lost. The next run can recheck;
        // session uniqueness prevents a second committed notification.
        failures++;
      }
    }
    return { busy: false as const, report, outcomes, failures };
  } finally {
    await store.release(claim.token);
  }
}
