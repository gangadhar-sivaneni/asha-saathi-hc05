-- TEST ONLY: run in the SQL Editor after connect_setup.sql, using four distinct
-- existing synthetic Auth accounts. The transaction is rolled back; no alerts
-- are committed and no notification job can see these test records.
begin;
do $$
declare
  citizen uuid := '00000000-0000-0000-0000-000000000001';
  primary_worker uuid := '00000000-0000-0000-0000-000000000002';
  backup_worker uuid := '00000000-0000-0000-0000-000000000003';
  unrelated uuid := '00000000-0000-0000-0000-000000000004';
  req uuid := gen_random_uuid();
  village text := 'qa-'||substr(replace(gen_random_uuid()::text,'-',''),1,20);
  state jsonb; rejected boolean := false;
begin
  if (select count(distinct id) from auth.users where id in (citizen,primary_worker,backup_worker,unrelated))<>4 then
    raise exception 'Replace the four placeholder UUIDs with four distinct synthetic Auth user IDs';
  end if;
  if has_table_privilege('authenticated','public.connect_requests','SELECT') or
     has_table_privilege('authenticated','public.connect_requests','INSERT') or
     has_function_privilege('authenticated','public.connect_route_due()','EXECUTE') then
    raise exception 'Direct table or internal job access is exposed';
  end if;
  insert into public.connect_staff(uid,display_name,role,availability) values
    (primary_worker,'QA Primary','asha','available'),(backup_worker,'QA Backup','anm','available')
    on conflict(uid) do update set role=excluded.role,availability=excluded.availability;
  if exists(select 1 from public.connect_staff where uid in (citizen,unrelated)) then
    raise exception 'Citizen and unrelated test accounts must not be enrolled staff';
  end if;
  insert into public.connect_villages(id,name,primary_uid,backup_uid) values(village,'QA Village',primary_worker,backup_worker);
  perform set_config('request.jwt.claim.sub',citizen::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',citizen::text,'role','authenticated')::text,true);
  perform public.connect_create(req,village,'sos','Synthetic QA request','','',null,null,null);
  perform public.connect_create(req,village,'sos','Synthetic QA request','','',null,null,null);
  if (select count(*) from public.connect_requests where id=req)<>1 then raise exception 'Retry duplicated request'; end if;
  if not exists(select 1 from public.connect_requests where id=req and recipient=primary_worker and status='routed') then raise exception 'Primary routing failed'; end if;
  state:=public.connect_snapshot(0);
  if not exists(select 1 from jsonb_array_elements(state->'requests') x where x->>'id'=req::text and x->>'mine'='true') then raise exception 'Citizen cannot see request'; end if;
  perform set_config('request.jwt.claim.sub',unrelated::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',unrelated::text,'role','authenticated')::text,true);
  state:=public.connect_snapshot(0);
  if exists(select 1 from jsonb_array_elements(state->'requests') x where x->>'id'=req::text) then raise exception 'Unrelated user saw private request'; end if;
  begin perform public.connect_action(req,'acknowledge'); exception when others then rejected:=true; end;
  if not rejected then raise exception 'Unrelated user acknowledged request'; end if;
  -- Simulate the server-side timer without waiting or making any external call.
  update public.connect_requests set routed_at=now()-interval '3 minutes' where id=req;
  perform public.connect_route_due();
  if not exists(select 1 from public.connect_requests where id=req and recipient=backup_worker and stage=2 and status='routed') then raise exception 'Backup routing failed'; end if;
  perform set_config('request.jwt.claim.sub',primary_worker::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',primary_worker::text,'role','authenticated')::text,true);
  rejected:=false;
  begin perform public.connect_action(req,'acknowledge'); exception when others then rejected:=true; end;
  if not rejected then raise exception 'Previous assignee acknowledged after forwarding'; end if;
  perform set_config('request.jwt.claim.sub',backup_worker::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',backup_worker::text,'role','authenticated')::text,true);
  perform public.connect_action(req,'acknowledge');
  perform public.connect_action(req,'arrange');
  perform public.connect_action(req,'close');
  if not exists(select 1 from public.connect_requests where id=req and status='closed') then raise exception 'Response lifecycle failed'; end if;
  raise notice 'PASS: idempotency, routing, account privacy, rejected transition, timed backup and acknowledgement lifecycle';
end $$;
rollback;
