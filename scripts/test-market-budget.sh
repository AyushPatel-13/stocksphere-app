#!/usr/bin/env bash
# Run against an isolated disposable PostgreSQL container, never a production database.
set -euo pipefail
container="${1:?isolated PostgreSQL service container ID required}"
psql() { docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -Atq "$@"; }
psql <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
SQL
psql < supabase/migrations/20261231000100_market_provider_budget.sql
# Ensure only the backend role can execute and neither public role can read usage.
psql <<'SQL'
DO $$
BEGIN
  IF has_function_privilege('anon','public.market_take_provider_slot(text)','EXECUTE')
     OR has_function_privilege('authenticated','public.market_take_provider_slot(text)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.market_take_provider_slot(text)','EXECUTE')
     OR has_table_privilege('anon','public.market_provider_usage','SELECT')
     OR has_table_privilege('authenticated','public.market_provider_usage','SELECT')
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.market_provider_usage'::regclass)
  THEN RAISE EXCEPTION 'Quota permissions or RLS incorrect'; END IF;
END $$;
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
run_parallel() {
  local provider="$1" total="$2" allowed="$3"
  local pids=()
  for ((i=1; i<=total; i++)); do
    (psql -c "SET ROLE service_role; SELECT public.market_take_provider_slot('$provider');" > "$tmp/$provider-$i") &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  local yes no
  yes=$(grep -hxc 't' "$tmp/$provider-"* | awk '{sum+=$1} END{print sum+0}')
  no=$(grep -hxc 'f' "$tmp/$provider-"* | awk '{sum+=$1} END{print sum+0}')
  test "$yes" -eq "$allowed"
  test "$no" -eq "$((total-allowed))"
  echo "$provider: $yes allowed, $no denied (concurrent)"
}
run_parallel twelve_data 12 7
run_parallel alpha_vantage 30 24
psql -c "UPDATE public.market_provider_usage SET requested_at=clock_timestamp()-interval '25 hours';"
test "$(psql -c "SET ROLE service_role; SELECT public.market_take_provider_slot('twelve_data');")" = t
test "$(psql -c "SET ROLE service_role; SELECT public.market_take_provider_slot('alpha_vantage');")" = t
if psql -c "SET ROLE anon; SELECT public.market_take_provider_slot('twelve_data');" >/dev/null 2>&1; then
  echo "Anonymous role unexpectedly reserved a slot" >&2; exit 1
fi
if psql -c "SET ROLE service_role; SELECT public.market_take_provider_slot('unknown');" >/dev/null 2>&1; then
  echo "Invalid provider unexpectedly accepted" >&2; exit 1
fi
echo "Quota concurrency, permissions, expiry and invalid-provider checks passed."
