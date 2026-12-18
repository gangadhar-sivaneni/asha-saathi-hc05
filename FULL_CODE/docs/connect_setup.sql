-- ASHA Connect: isolated, synthetic-data coordination pilot. Run as project owner.
-- Existing field_records and its policies are untouched. No direct table access from clients.
begin;
create table if not exists public.connect_staff (
  uid uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  role text not null check (role in ('asha','anm','coordinator','admin')),
  availability text not null default 'unknown' check (availability in ('available','busy','unavailable','unknown')),
  updated_at timestamptz not null default now()
);
create table if not exists public.connect_villages (
  id text primary key check (id ~ '^[a-z0-9-]{1,48}$'),
  name text not null check (char_length(name) between 1 and 80),
  primary_uid uuid references public.connect_staff(uid) on delete set null,
  backup_uid uuid references public.connect_staff(uid) on delete set null,
  coordinator_uid uuid references public.connect_staff(uid) on delete set null,
  contact text check (contact is null or contact ~ '^\+?[0-9]{7,15}$'),
  facility text check (char_length(facility) <= 100),
  check (primary_uid is null or backup_uid is null or primary_uid <> backup_uid),
  check (coordinator_uid is null or (coordinator_uid is distinct from primary_uid and coordinator_uid is distinct from backup_uid))
);
create table if not exists public.connect_requests (
  id uuid primary key,
  creator uuid not null references auth.users(id) on delete cascade,
  village_id text not null references public.connect_villages(id),
  kind text not null check (kind in ('sos','visit','referral')),
  note text not null check (char_length(note) <= 300),
  contact text not null default '' check (contact = '' or contact ~ '^\+?[0-9]{7,15}$'),
  landmark text not null default '' check (char_length(landmark) <= 120),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  requested_day date,
  status text not null default 'unassigned' check (status in ('unassigned','routed','acknowledged','arranged','closed','cancelled')),
  recipient uuid references public.connect_staff(uid) on delete set null,
  stage integer not null default 0 check (stage between 0 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  routed_at timestamptz,
  check ((latitude is null) = (longitude is null))
);
create index if not exists connect_requests_creator on public.connect_requests(creator,created_at desc);
create index if not exists connect_requests_recipient on public.connect_requests(recipient,status);
create index if not exists connect_requests_routing on public.connect_requests(status,routed_at);
create index if not exists connect_requests_village on public.connect_requests(village_id,status,created_at desc);
create table if not exists public.connect_events (
  seq bigint generated always as identity primary key,
  request_id uuid not null references public.connect_requests(id) on delete cascade,
  status text not null,
  at timestamptz not null default now()
);
create index if not exists connect_events_request_seq on public.connect_events(request_id,seq);
create table if not exists public.connect_families (
  id uuid primary key,
  creator uuid not null references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 60),
  relationship text not null check (relationship in ('self','parent','child','partner','other'))
);
alter table public.connect_staff enable row level security;
alter table public.connect_villages enable row level security;
alter table public.connect_requests enable row level security;
alter table public.connect_events enable row level security;
alter table public.connect_families enable row level security;
revoke all on public.connect_staff, public.connect_villages, public.connect_requests, public.connect_events, public.connect_families from public, anon, authenticated;

-- Internal function. A timed-out recipient cannot acknowledge after forwarding (same row lock).
-- "routed" means assigned in the database, not notification delivery. No medical priority inferred.
create or replace function public.connect_route(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.connect_requests; v public.connect_villages; candidate uuid; next_stage integer;
begin
  select * into r from public.connect_requests where id=p_id for update;
  if not found or r.status not in ('unassigned','routed') then return; end if;
  select * into v from public.connect_villages where id=r.village_id;
  for next_stage in (r.stage+1)..3 loop
    candidate := (array[v.primary_uid,v.backup_uid,v.coordinator_uid])[next_stage];
    if candidate is not null and exists (
      select 1 from public.connect_staff s where s.uid=candidate and s.role in ('asha','anm','coordinator')
        and s.availability not in ('busy','unavailable')
    ) then
      update public.connect_requests set recipient=candidate,stage=next_stage,status='routed',routed_at=now(),updated_at=now() where id=p_id;
      insert into public.connect_events(request_id,status) values(p_id,'routed');
      return;
    end if;
  end loop;
  update public.connect_requests set recipient=null,stage=3,status='unassigned',routed_at=null,updated_at=now() where id=p_id;
  insert into public.connect_events(request_id,status) values(p_id,'unassigned');
end $$;

create or replace function public.connect_create(p_id uuid,p_village text,p_kind text,p_note text,p_contact text,p_landmark text,p_lat double precision,p_lon double precision,p_day date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  if exists (select 1 from public.connect_requests where id=p_id and creator=u) then return p_id; end if;
  if (select count(*) from public.connect_requests where creator=u and created_at>now()-interval '10 minutes') >= 5 then raise exception 'Request limit reached'; end if;
  if p_kind not in ('sos','visit','referral') or (p_kind <> 'sos' and p_day is not null and p_day < current_date) then raise exception 'Invalid request'; end if;
  insert into public.connect_requests(id,creator,village_id,kind,note,contact,landmark,latitude,longitude,requested_day)
  values(p_id,u,p_village,p_kind,coalesce(p_note,''),coalesce(p_contact,''),coalesce(p_landmark,''),p_lat,p_lon,p_day);
  insert into public.connect_events(request_id,status) values(p_id,'created');
  perform public.connect_route(p_id);
  return p_id;
end $$;

create or replace function public.connect_action(p_id uuid,p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r public.connect_requests; ns text;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into r from public.connect_requests where id=p_id for update;
  if not found then raise exception 'Request unavailable'; end if;
  if p_action='cancel' and r.creator=u and r.status in ('unassigned','routed','acknowledged','arranged') then ns:='cancelled';
  elsif r.recipient=u and exists(select 1 from public.connect_staff where uid=u and role in ('asha','anm','coordinator')) then
    case
      when p_action='acknowledge' and r.status='routed' then ns:='acknowledged';
      when p_action='arrange' and r.status='acknowledged' then ns:='arranged';
      when p_action='close' and r.status in ('acknowledged','arranged') then ns:='closed';
      when p_action='forward' and r.status in ('routed','acknowledged') then
        update public.connect_requests set status='routed' where id=p_id;
        perform public.connect_route(p_id); return;
      else raise exception 'Invalid transition';
    end case;
  else raise exception 'Request unavailable'; end if;
  update public.connect_requests set status=ns,updated_at=now() where id=p_id;
  insert into public.connect_events(request_id,status) values(p_id,ns);
end $$;

create or replace function public.connect_availability(p_state text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_state not in ('available','busy','unavailable','unknown') then raise exception 'Invalid state'; end if;
  update public.connect_staff set availability=p_state,updated_at=now() where uid=auth.uid() and role <> 'admin';
  if not found then raise exception 'Verified worker required'; end if;
end $$;

-- Server-side escalation does not depend on a citizen or worker leaving the app open.
-- 2 minutes is a DEMO workflow interval, never a recommendation to wait for medical care.
create or replace function public.connect_route_due() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.connect_requests where status='routed' and kind in ('sos','referral')
    and (routed_at < now()-interval '2 minutes' or recipient is null or exists
      (select 1 from public.connect_staff s where s.uid=recipient and s.availability in ('busy','unavailable')))
    order by routed_at limit 100 for update skip locked
  loop perform public.connect_route(r.id); end loop;
end $$;

create or replace function public.connect_family(p_id uuid,p_name text,p_relation text,p_remove boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_remove then delete from public.connect_families where id=p_id and creator=u; return; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,1));
  if (select count(*) from public.connect_families where creator=u)>=12 then raise exception 'Profile limit'; end if;
  insert into public.connect_families(id,creator,nickname,relationship) values(p_id,u,p_name,p_relation)
  on conflict(id) do nothing;
end $$;

-- Only project-owner-provisioned admin can enrol staff. No self-promotion or arbitrary email lookup.
create or replace function public.connect_admin_staff(p_uid uuid,p_name text,p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.connect_staff where uid=auth.uid() and role='admin') then raise exception 'Administrator required'; end if;
  if p_role not in ('asha','anm','coordinator') then raise exception 'Invalid role'; end if;
  insert into public.connect_staff(uid,display_name,role) values(p_uid,p_name,p_role)
  on conflict(uid) do update set display_name=excluded.display_name,role=excluded.role
  where public.connect_staff.role <> 'admin';
end $$;
create or replace function public.connect_admin_route(p_id text,p_name text,p_primary uuid,p_backup uuid,p_coordinator uuid,p_contact text,p_facility text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.connect_staff where uid=auth.uid() and role='admin') then raise exception 'Administrator required'; end if;
  if (p_primary is not null and not exists(select 1 from public.connect_staff where uid=p_primary and role='asha'))
  or (p_backup is not null and not exists(select 1 from public.connect_staff where uid=p_backup and role in ('asha','anm')))
  or (p_coordinator is not null and not exists(select 1 from public.connect_staff where uid=p_coordinator and role in ('anm','coordinator')))
  then raise exception 'Invalid worker role'; end if;
  insert into public.connect_villages(id,name,primary_uid,backup_uid,coordinator_uid,contact,facility)
  values(p_id,p_name,p_primary,p_backup,p_coordinator,nullif(p_contact,''),nullif(p_facility,''))
  on conflict(id) do update set name=excluded.name,primary_uid=excluded.primary_uid,backup_uid=excluded.backup_uid,
    coordinator_uid=excluded.coordinator_uid,contact=excluded.contact,facility=excluded.facility;
end $$;

-- Replace the pre-release no-argument overload, if a previous pilot was installed.
drop function if exists public.connect_snapshot();
create or replace function public.connect_snapshot(p_page integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); role_name text; result jsonb; page_no integer := greatest(0,least(coalesce(p_page,0),200));
begin
  if u is null then raise exception 'Authentication required'; end if;
  select role into role_name from public.connect_staff where uid=u;
  with visible as (
    select r.* from public.connect_requests r join public.connect_villages v on v.id=r.village_id
    where r.creator=u or r.recipient=u or (role_name in ('anm','coordinator') and v.coordinator_uid=u)
  )
  select jsonb_build_object(
    'page',page_no,'visible_total',(select count(*) from visible),
    'assigned_pending',(select count(*) from visible where recipient=u and status='routed'),
    'worker_counts',(select jsonb_build_object('routed',count(*) filter(where status='routed'),'acknowledged',count(*) filter(where status='acknowledged'),'arranged',count(*) filter(where status='arranged'),'closed',count(*) filter(where status='closed')) from visible where recipient=u or creator<>u),
    'uid',u,'role',coalesce(role_name,'citizen'),
    'staff',(select to_jsonb(s) from public.connect_staff s where uid=u),
    'villages',coalesce((select jsonb_agg(jsonb_build_object(
       'id',v.id,'name',v.name,'contact',v.contact,'facility',v.facility,
       'primary_name',p.display_name,'primary_state',case when p.updated_at < now()-interval '30 minutes' then 'unknown' else p.availability end,
       'primary_uid',case when role_name='admin' then v.primary_uid end,
       'backup_uid',case when role_name='admin' then v.backup_uid end,
       'coordinator_uid',case when role_name='admin' then v.coordinator_uid end
    ) order by v.name) from public.connect_villages v left join public.connect_staff p on p.uid=v.primary_uid),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(to_jsonb(x) order by case when x.status in ('routed','unassigned','acknowledged','arranged') then 0 else 1 end, case when x.kind='sos' then 0 when x.kind='referral' then 1 else 2 end, x.created_at desc,x.id) from (
       select r.id,r.creator=u as mine,r.recipient=u as assigned,r.village_id,v.name as village,r.kind,r.note,r.contact,r.landmark,
       r.latitude,r.longitude,r.requested_day,r.status,r.stage,r.created_at,r.updated_at,r.routed_at,s.display_name as recipient_name,
       (select coalesce(jsonb_agg(jsonb_build_object('status',e.status,'at',e.at) order by e.seq),'[]'::jsonb) from public.connect_events e where e.request_id=r.id) as events
       from visible r join public.connect_villages v on v.id=r.village_id left join public.connect_staff s on s.uid=r.recipient
       order by case when r.status in ('routed','unassigned','acknowledged','arranged') then 0 else 1 end, case when r.kind='sos' then 0 when r.kind='referral' then 1 else 2 end, r.created_at desc,r.id limit 150 offset page_no*150
    ) x),'[]'::jsonb),
    'family',coalesce((select jsonb_agg(to_jsonb(f)-'creator') from public.connect_families f where creator=u),'[]'::jsonb),
    'directory',case when role_name='admin' then coalesce((select jsonb_agg(to_jsonb(s)) from public.connect_staff s),'[]'::jsonb) else '[]'::jsonb end
  ) into result;
  return result;
end $$;

-- All functions are deny-by-default; expose only public RPC surface to signed-in identities.
revoke all on function public.connect_route(uuid),public.connect_route_due(),public.connect_create(uuid,text,text,text,text,text,double precision,double precision,date),public.connect_action(uuid,text),public.connect_availability(text),public.connect_family(uuid,text,text,boolean),public.connect_admin_staff(uuid,text,text),public.connect_admin_route(text,text,uuid,uuid,uuid,text,text),public.connect_snapshot(integer) from public,anon,authenticated;
grant execute on function public.connect_create(uuid,text,text,text,text,text,double precision,double precision,date),public.connect_action(uuid,text),public.connect_availability(text),public.connect_family(uuid,text,text,boolean),public.connect_admin_staff(uuid,text,text),public.connect_admin_route(text,text,uuid,uuid,uuid,text,text),public.connect_snapshot(integer) to authenticated;
commit;

-- Optional but REQUIRED for automatic forward when no device is open:
-- Enable pg_cron in Supabase Integrations, then run:
-- select cron.schedule('asha-connect-route','* * * * *','select public.connect_route_due()');
-- Bootstrap one administrator ONLY with a verified auth.users id from Authentication > Users:
-- insert into public.connect_staff(uid,display_name,role) values ('YOUR-VERIFIED-UUID','Demo administrator','admin');
