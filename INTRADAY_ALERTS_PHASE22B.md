# Phase 22B — bounded intraday alert shadow monitoring

Status: initial implementation, **not enabled or scheduled**. Production retains the
existing daily cron at 22:15 UTC. No migration, production environment change,
shared quota, real-user telemetry, new AI request, or alert delivery is part of
this increment.

## Manual preview-only staging contract

POST /api/alerts/intraday is deliberately inaccessible in Production. It returns
404 unless the Vercel environment is preview AND both server-only settings
ALERTS_INTRADAY_SHADOW_ENABLED=true and ALERTS_INTRADAY_SHADOW_SECRET are set.
Use a distinct random secret in a **dedicated preview deployment**, not the daily
CRON_SECRET. Leave the settings absent/false in all production and unapproved
preview deployments. It requires a Bearer token and returns private/no-store.
Use manual requests only. Do not use the old manual Supabase scheduler SQL.

The request is an explicitly synthetic fixture set, not an account or saved
alert ID. Never send owner identifiers, notes or real portfolios. Example:

```json
{"rules":[{"assetType":"stock","symbol":"TCS","condition":"above","threshold":1000},{"assetType":"stock","symbol":"AAPL","condition":"day_up","threshold":3}]}
```

Optional fields: referencePrice for move_pct, repeatMode (once/every_session),
createdAt, lastCheckedAt and lastFiredQuoteTime (epoch ms). With no createdAt,
the fixture simulates an alert created 24 hours ago. Unknown fields and invalid
rules fail closed. No DB reads/writes, firing, notification, or private-data
export. Only market instrument identifiers go through existing quote providers.
Response contains aggregate counts, not input rule details.

## Monitoring policy

- Up to 100 rules and 20 distinct instruments per run; max 32 KiB request.
  Least-recently checked fixtures are selected first. Rules sharing the same
  instrument reuse a quote. This is a per-run *instrument* budget, not a
  distributed or hard HTTP request quota (providers may retry internally).
- India and US use the existing exchange timetable (US holidays and DST; India
  weekday fallback until a staging exchange calendar is validated). Crypto
  is eligible all day. Unknown exchange schedules, IPO/F&O events and 52-week
  history rules defer to the daily checker. No closed-market stock fetching.
- Freshness is checked after fetching, with a 15-minute limit, no future/invalid
  quote times, no previous-session quotes and no re-evaluation of an old check.
  A repeated rule already fired today is suppressed. No missing prices fabricated.
- Existing batched Upstox + Yahoo chart chain only; no Twelve Data or Alpha
  Vantage credits spent by this code. Provider exceptions/empty responses count
  as unpriced; an exception is flagged in aggregate diagnostics.
- The preview path is manual and read-only/synthetic. It does not prove real-user
  notification delivery. It does not implement a distributed lease, persisted
  round-robin job state, hard provider request quotas, or a production scheduler.

## Staging acceptance checklist (before any scheduler approval)

1. Configure a dedicated preview with a separate preview secret; check disabled
   production routing and authentication failures without exposing the secret.
2. Run a small fixture sample during India and US trading sessions, on a weekend,
   and during a simulated outage. Check counts against quote timestamps and
   market schedule; confirm no real alerts or notifications changed.
3. Measure actual provider operations, runtime, and freshness coverage over
   multiple manual runs. Document safe concurrency and quota budgets, account
   for holidays, partial failures, and overlap with the existing daily checker.
4. Before adding a delivery path, implement durable lease/rotation, idempotent
   delivery across concurrent runs, bounded backoff, and audit/recovery handling.
   Use a separate staging DB and test accounts for end-to-end delivery tests.
5. Only after successful staging validation and explicit owner approval consider
   a scheduled rollout. Keep shared quota and real-user telemetry disabled.
