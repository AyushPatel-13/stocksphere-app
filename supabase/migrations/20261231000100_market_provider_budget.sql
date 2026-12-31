-- Review/apply before enabling MARKET_SHARED_QUOTA_ENABLED=true.
-- Server-only rolling global quota for the two metered backup providers.
-- Rollback: disable the feature flag, then drop the function and table if desired.
create table if not exists public.market_provider_usage (
  provider text not null check (provider in ('twelve_data', 'alpha_vantage')),
  requested_at timestamptz not null default clock_timestamp()
);
create index if not exists market_provider_usage_provider_time_idx
  on public.market_provider_usage (provider, requested_at);
alter table public.market_provider_usage enable row level security;
revoke all on public.market_provider_usage from public, anon, authenticated;

create or replace function public.market_take_provider_slot(p_provider text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  quota_limit integer;
  quota_window interval;
  at_time timestamptz;
begin
  case p_provider
    when 'twelve_data' then quota_limit := 7; quota_window := interval '1 minute';
    when 'alpha_vantage' then quota_limit := 24; quota_window := interval '24 hours';
    else raise exception 'Unknown market provider' using errcode = '22023';
  end case;
  perform pg_advisory_xact_lock(hashtextextended('market_provider_usage:' || p_provider, 0));
  at_time := clock_timestamp();
  delete from public.market_provider_usage
    where provider = p_provider and requested_at <= at_time - quota_window;
  if (select count(*) from public.market_provider_usage where provider = p_provider) >= quota_limit then
    return false;
  end if;
  insert into public.market_provider_usage (provider, requested_at) values (p_provider, at_time);
  return true;
end;
$$;
revoke all on function public.market_take_provider_slot(text) from public, anon, authenticated;
grant execute on function public.market_take_provider_slot(text) to service_role;
