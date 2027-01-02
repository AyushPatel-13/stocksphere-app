-- Execute only in a disposable staging database after the manual 22C SQL.
-- Synthetic account and all writes roll back.
begin;
insert into auth.users (id, aud, role, email) values
 ('00000000-0000-4000-8000-000000002201','authenticated','authenticated','alert-stage-a@example.invalid'),
 ('00000000-0000-4000-8000-000000002202','authenticated','authenticated','alert-stage-b@example.invalid');
insert into public.intraday_staging_users values ('00000000-0000-4000-8000-000000002201');
insert into public.price_alerts(id,user_id,symbol,condition,threshold,repeat_mode,created_at) values
 ('00000000-0000-4000-8000-000000002211','00000000-0000-4000-8000-000000002201','TCS','above',100,'once',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000002212','00000000-0000-4000-8000-000000002201','INFY','day_up',2,'every_session',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000002213','00000000-0000-4000-8000-000000002201','RELIANCE','above',100,'once',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000002214','00000000-0000-4000-8000-000000002201','SBIN','above',100,'once',now()-interval '1 hour'),
 ('00000000-0000-4000-8000-000000002215','00000000-0000-4000-8000-000000002202','HAL','above',100,'once',now()-interval '1 hour');

do $$
declare
  u uuid := '00000000-0000-4000-8000-000000002201';
  other_user uuid := '00000000-0000-4000-8000-000000002202';
  once_id uuid := '00000000-0000-4000-8000-000000002211';
  repeat_id uuid := '00000000-0000-4000-8000-000000002212';
  edited_id uuid := '00000000-0000-4000-8000-000000002213';
  retry_id uuid := '00000000-0000-4000-8000-000000002214';
  other_id uuid := '00000000-0000-4000-8000-000000002215';
  claim jsonb; t uuid; session text; qt timestamptz := now()-interval '2 minutes'; r text;
begin
  session := 'IN:' || to_char(qt at time zone 'Asia/Kolkata','YYYY-MM-DD');
  if has_function_privilege('authenticated','public.intraday_stage_claim(uuid)','EXECUTE') or
     has_function_privilege('anon','public.intraday_stage_commit(uuid,uuid,bigint,timestamptz,numeric,numeric,text,text,text,text,text,text)','EXECUTE') then
     raise exception 'FAIL: public execution';
  end if;
  begin
    perform public.intraday_stage_claim(other_user);
    raise exception 'FAIL: nonallowlisted account accepted';
  exception when raise_exception then
    if sqlerrm <> 'Not a staging test account' then raise; end if;
  end;
  claim := public.intraday_stage_claim(u); t := (claim->>'token')::uuid;
  if jsonb_array_length(claim->'rows') <> 4 then raise exception 'FAIL: wrong account scope'; end if;
  if public.intraday_stage_claim(u) is not null then raise exception 'FAIL: overlapping lease'; end if;
  r := public.intraday_stage_commit(t, once_id,null,qt,101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'changed' then raise exception 'FAIL: missing revision %',r; end if;
  r := public.intraday_stage_commit(t, other_id,0,qt,101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'changed' then raise exception 'FAIL: wrong account commit %',r; end if;
  r := public.intraday_stage_commit(t, once_id,0,qt,101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'delivered' or (select status from public.price_alerts where id=once_id) <> 'triggered' then raise exception 'FAIL: once delivery %',r; end if;
  r := public.intraday_stage_commit(t, once_id,0,qt,101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'changed' then raise exception 'FAIL: once replay %',r; end if;
  r := public.intraday_stage_commit(t, repeat_id,0,qt,101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'delivered' or (select status from public.price_alerts where id=repeat_id) <> 'active' then raise exception 'FAIL: repeat delivery %',r; end if;
  r := public.intraday_stage_commit(t, repeat_id,0,qt+interval '1 second',101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'duplicate' then raise exception 'FAIL: repeat replay %',r; end if;
  update public.price_alerts set threshold=200 where id=edited_id;
  r := public.intraday_stage_commit(t, edited_id,0,qt,201,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'changed' then raise exception 'FAIL: edited rule %',r; end if;
  r := public.intraday_stage_commit(t, retry_id,0,qt,99,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'checked' then raise exception 'FAIL: false rule %',r; end if;
  -- A constraint failure on the notification must roll back event and state.
  begin
    perform public.intraday_stage_commit(t,retry_id,0,qt+interval '2 seconds',101,3,'INR','Upstox',session,'','test','/alerts');
    raise exception 'FAIL: invalid notification committed';
  exception when check_violation then null;
  end;
  if exists(select 1 from public.alert_events where alert_id=retry_id) or
     (select status from public.price_alerts where id=retry_id) <> 'active' then raise exception 'FAIL: partial transaction'; end if;
  insert into public.user_preferences(user_id,alert_notifications) values(u,false);
  r := public.intraday_stage_commit(t,retry_id,0,qt+interval '2 seconds',101,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'recorded' then raise exception 'FAIL: preference %',r; end if;
  if (select count(*) from public.notifications where user_id=u) <> 2 or
     (select count(*) from public.alert_events where user_id=u) <> 3 then raise exception 'FAIL: duplicate or missing rows'; end if;
  update public.intraday_staging_lease set expires_at=clock_timestamp()-interval '1 second';
  r := public.intraday_stage_commit(t,edited_id,1,qt,201,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'lease_lost' then raise exception 'FAIL: expired lease %',r; end if;
  claim := public.intraday_stage_claim(u);
  if (claim->>'token')::uuid = t then raise exception 'FAIL: expired lease reused'; end if;
  perform public.intraday_stage_release(t);
  if not exists(select 1 from public.intraday_staging_lease where token=(claim->>'token')::uuid) then raise exception 'FAIL: old release removed newer lease'; end if;
  perform public.intraday_stage_release((claim->>'token')::uuid);
  r := public.intraday_stage_commit(t,edited_id,1,qt,201,3,'INR','Upstox',session,'test','test','/alerts');
  if r <> 'lease_lost' then raise exception 'FAIL: released lease %',r; end if;
end $$;
rollback;
