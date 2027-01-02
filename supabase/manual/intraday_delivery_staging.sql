-- Phase 22C: STAGING ONLY. Never run against production; not a migration.
-- Requires the existing alerts and smart alerts migrations. No cron/job is created.
begin;
alter table public.price_alerts add column if not exists intraday_attempt_at timestamptz;
alter table public.price_alerts add column if not exists intraday_quote_at timestamptz;
alter table public.price_alerts add column if not exists intraday_revision bigint not null default 0;

-- A revision invalidates claims if a member edits, pauses, resumes or deletes a rule.
create or replace function public.intraday_rule_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.status, new.threshold, new.reference_price, new.repeat_mode, new.symbol, new.asset_type, new.condition)
      is distinct from (old.status, old.threshold, old.reference_price, old.repeat_mode, old.symbol, old.asset_type, old.condition) then
    new.intraday_revision := old.intraday_revision + 1;
  end if;
  return new;
end;
$$;
drop trigger if exists intraday_rule_revision on public.price_alerts;
create trigger intraday_rule_revision before update on public.price_alerts
for each row execute function public.intraday_rule_revision();

create table if not exists public.intraday_staging_lease (
  singleton boolean primary key default true check (singleton),
  token uuid not null,
  test_user uuid not null,
  expires_at timestamptz not null
);
alter table public.intraday_staging_lease enable row level security;
revoke all on public.intraday_staging_lease from public, anon, authenticated;

-- Explicit allowlist of dedicated test accounts, empty by default.
create table if not exists public.intraday_staging_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.intraday_staging_users enable row level security;
revoke all on public.intraday_staging_users from public, anon, authenticated;

create or replace function public.intraday_stage_claim(p_user uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t uuid := gen_random_uuid(); picked jsonb;
begin
  if not exists (select 1 from public.intraday_staging_users where user_id = p_user) then
    raise exception 'Not a staging test account';
  end if;
  insert into public.intraday_staging_lease (singleton, token, test_user, expires_at)
    values (true, t, p_user, clock_timestamp() + interval '2 minutes')
    on conflict (singleton) do update set token = excluded.token, test_user = excluded.test_user, expires_at = excluded.expires_at
    where public.intraday_staging_lease.expires_at <= clock_timestamp();
  if not found then return null; end if;
  with instruments as (
    select asset_type, symbol, min(coalesce(intraday_attempt_at, '-infinity'::timestamptz)) as attempted
      from public.price_alerts where user_id = p_user and status = 'active'
      and condition in ('above','below','day_up','day_down','move_pct')
      group by asset_type, symbol order by attempted, asset_type, symbol limit 20
  ), candidates as (
    select a.id from public.price_alerts a join instruments i using (asset_type, symbol)
      where a.user_id = p_user and a.status = 'active'
      and a.condition in ('above','below','day_up','day_down','move_pct')
      order by a.intraday_attempt_at nulls first, a.id limit 100 for update of a skip locked
  ), marked as (
    update public.price_alerts a set intraday_attempt_at = clock_timestamp()
      from candidates c where a.id = c.id
      returning a.id, a.asset_type, a.symbol, a.condition, a.threshold,
        a.reference_price, a.repeat_mode, a.created_at,
        greatest(a.last_checked_at, a.intraday_quote_at) as last_checked_at,
        a.fired_quote_time, a.intraday_revision
  )
  select coalesce(jsonb_agg(to_jsonb(marked)), '[]'::jsonb) into picked from marked;
  return jsonb_build_object('token', t, 'rows', picked);
end;
$$;

create or replace function public.intraday_stage_release(p_token uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.intraday_staging_lease where singleton and token = p_token;
$$;

-- Atomically verify the lease and the current rule, record an event, update
-- status and write the in-app notification. A failure rolls back all changes.
create or replace function public.intraday_stage_commit(
  p_token uuid, p_alert uuid, p_revision bigint, p_quote_time timestamptz,
  p_price numeric, p_change numeric, p_currency text, p_source text,
  p_session text, p_title text, p_body text, p_link text
) returns text language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; a public.price_alerts%rowtype; matched boolean; v numeric; event_id uuid;
begin
  select test_user into owner_id from public.intraday_staging_lease
    where singleton and token = p_token and expires_at > clock_timestamp() for update;
  if not found then return 'lease_lost'; end if;
  select * into a from public.price_alerts where id = p_alert and user_id = owner_id for update;
  if not found or p_revision is null or a.status <> 'active' or a.intraday_revision <> p_revision then return 'changed'; end if;
  if p_quote_time is null or p_quote_time > clock_timestamp() or p_quote_time < clock_timestamp() - interval '15 minutes'
     or p_quote_time <= a.created_at or p_quote_time <= greatest(a.last_checked_at, a.intraday_quote_at)
     or p_price is null or p_price <= 0 or p_price::text in ('NaN','Infinity','-Infinity')
     or p_source is null or p_source not in ('Upstox','Yahoo')
     or p_session is null or p_session !~ '^(IN|US|CRYPTO):[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or substring(p_session from 1 for position(':' in p_session)-1) not in ('IN','US','CRYPTO')
     or substring(p_session from position(':' in p_session)+1) <> to_char(p_quote_time at time zone
          (case when p_session like 'US:%' then 'America/New_York' else 'Asia/Kolkata' end), 'YYYY-MM-DD')
     or (a.asset_type = 'crypto') <> (p_session like 'CRYPTO:%')
     or a.condition not in ('above','below','day_up','day_down','move_pct') then return 'invalid'; end if;
  if a.threshold is null or a.threshold::text in ('NaN','Infinity','-Infinity') or a.threshold <= 0 then return 'invalid'; end if;
  if a.condition in ('day_up','day_down') and (p_change is null or p_change::text in ('NaN','Infinity','-Infinity')) then return 'invalid'; end if;
  if a.condition = 'move_pct' and (a.reference_price is null or a.reference_price <= 0 or a.reference_price::text in ('NaN','Infinity','-Infinity')) then return 'invalid'; end if;
  v := case when a.condition in ('day_up','day_down') then p_change
         when a.condition = 'move_pct' then (p_price - a.reference_price) / a.reference_price * 100 else p_price end;
  matched := case a.condition when 'above' then v >= a.threshold when 'below' then v <= a.threshold
        when 'day_up' then v >= a.threshold when 'day_down' then v <= -a.threshold
        when 'move_pct' then abs(v) >= a.threshold else false end;
  update public.price_alerts set intraday_quote_at = p_quote_time where id = a.id;
  if not matched then return 'checked'; end if;
  insert into public.alert_events (alert_id, user_id, value, price, currency, source, quote_time, session_key)
    values (a.id, a.user_id, v, p_price, p_currency, p_source, p_quote_time, p_session)
    on conflict (alert_id, session_key) do nothing returning id into event_id;
  if event_id is null then return 'duplicate'; end if;
  update public.price_alerts set
    last_fired_at = clock_timestamp(), fired_source = p_source, fired_quote_time = p_quote_time,
    status = case when a.repeat_mode = 'every_session' and a.condition in ('day_up','day_down') then 'active' else 'triggered' end,
    triggered_at = case when a.repeat_mode = 'every_session' and a.condition in ('day_up','day_down') then a.triggered_at else clock_timestamp() end,
    triggered_value = case when a.repeat_mode = 'every_session' and a.condition in ('day_up','day_down') then a.triggered_value else v end
    where id = a.id;
  if coalesce((select alert_notifications from public.user_preferences where user_id = a.user_id), true) then
    insert into public.notifications (user_id, kind, title, body, link)
      values (a.user_id, 'price_alert', p_title, p_body, p_link);
    return 'delivered';
  end if;
  return 'recorded';
end;
$$;
revoke all on function public.intraday_stage_claim(uuid) from public, anon, authenticated;
revoke all on function public.intraday_stage_release(uuid) from public, anon, authenticated;
revoke all on function public.intraday_stage_commit(uuid,uuid,bigint,timestamptz,numeric,numeric,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.intraday_stage_claim(uuid) to service_role;
grant execute on function public.intraday_stage_release(uuid) to service_role;
grant execute on function public.intraday_stage_commit(uuid,uuid,bigint,timestamptz,numeric,numeric,text,text,text,text,text,text) to service_role;
commit;
