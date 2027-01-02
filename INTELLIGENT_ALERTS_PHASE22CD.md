# Phases 22C + 22D — reliable test delivery and alert explanations

**Deployment gates:** Production scheduler unchanged. Neither shared quota nor
real-user telemetry is enabled. Phase 22C is preview-only, off by default;
the SQL below is manual, not in migrations. No cron is created. The 22D
explanation panel uses existing owner-only alert event reads.

## 22C: manual staging delivery

- Durable, expiring lease with fencing token; a late worker can't commit or
  release a newer lease. Oldest attempted distinct instruments (20 max) rotate
  across runs, up to 100 rules. Existing quote batch/cache path is reused.
- The database checks current status and rule revision under lock, validates
  quote freshness and source, recomputes the rule result, checkpoints the
  observed quote, and atomically inserts the event, changes the alert and
  inserts the in-app notification (if the user opted in). The event's unique
  session key prevents duplicated repeat delivery. Failed notification writes
  roll back the event and alert state, making retry possible.
- No account ID can be supplied via HTTP. Preview uses a **separate staging
  Supabase URL/service key**, dedicated test-account UUID and separate
  preview-only secret. The test account must also be allowlisted explicitly
  in the staging database. Production always returns 404.
- Apply `supabase/manual/intraday_delivery_staging.sql` only in an isolated
  staging database, after the original alerts/smart-alerts schema. Insert the
  dedicated test user's UUID into `intraday_staging_users`. Configure the
  five staging settings in .env.example only in the preview. POST with an
  Authorization Bearer header and **no request body** to /api/alerts/staging-delivery.
  Never configure the daily scheduler to call this endpoint. Leave the
  production scheduler as-is.
- Run `supabase/tests/intraday_delivery_staging.test.sql` in a disposable local
  PostgreSQL instance or isolated staging DB. It rolls back its synthetic
  account data. This iteration was also tested using an ephemeral PGlite
  PostgreSQL instance with minimal Supabase role/auth scaffolding.
- Before a real production delivery rollout: validate 22B/22C in dedicated
  staging during trading sessions, prove concurrent retries and failure
  recovery through PostgREST, measure actual provider quota/latency, and
  migrate the existing daily checker to the same atomic transaction/lease
  contract to prevent overlapping legacy operations. Market holidays and
  52-week/event rules retain the daily path. Production enablement is separate.

## 22D: Explain firing

- On a triggered or previously fired rule, the member can show the most recent
  existing alert event under Supabase RLS. Displays observed price, recorded
  percentage (where applicable), provider and UTC timestamp. Missing evidence
  is unavailable, not fabricated. Historical thresholds are not reconstructed
  from current editable fields. No DB migration is needed for this read path.
- An explicitly clicked AI research action for stock evidence uses the existing
  authenticated, rate-limited agent. It sends only a validated public ticker
  and the UTC observation date, with instructions to separate possible context
  from verified causality and report unavailable historical data. No alert ID,
  thresholds, notes, holdings, account data or automatic AI request.
- AI context can be incomplete; it is not a verified causal attribution.
  Non-stock events show recorded evidence but have no AI research hand-off yet.
  Signed-in UI and actual LLM validation remain staging acceptance steps.
