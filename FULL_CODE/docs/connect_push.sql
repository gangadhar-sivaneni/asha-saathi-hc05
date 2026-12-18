-- Optional background notification transport. Run AFTER connect_setup.sql.
begin;
create table if not exists public.connect_push_tokens (
  token text primary key check (char_length(token) between 20 and 512),
  uid uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now()+interval '30 days'
);
create table if not exists public.connect_push_jobs (
  event_seq bigint not null references public.connect_events(seq) on delete cascade,
  token text not null references public.connect_push_tokens(token) on delete cascade,
  attempts integer not null default 0,
  locked_until timestamptz not null default now(),
  accepted_at timestamptz,
  primary key(event_seq,token)
);
create index if not exists connect_push_tokens_uid on public.connect_push_tokens(uid,expires_at);
create index if not exists connect_push_jobs_ready on public.connect_push_jobs(locked_until,event_seq) where accepted_at is null and attempts<3;
alter table public.connect_push_tokens enable row level security;
alter table public.connect_push_jobs enable row level security;
revoke all on public.connect_push_tokens, public.connect_push_jobs from public,anon,authenticated;
create or replace function public.connect_push_register(p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.connect_staff where uid=auth.uid() and role in ('asha','anm','coordinator')) then raise exception 'Verified worker required'; end if;
  insert into public.connect_push_tokens(token,uid) values(p_token,auth.uid())
  on conflict(token) do update set uid=excluded.uid,expires_at=now()+interval '30 days';
end $$;
create or replace function public.connect_push_remove(p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.connect_push_tokens where token=p_token and uid=auth.uid();
end $$;
create or replace function public.connect_push_claim() returns table(event_seq bigint,token text)
language plpgsql security definer set search_path='' as $$
begin
  -- Only current routed events; no historical notifications and no personal data in payload.
  insert into public.connect_push_jobs(event_seq,token)
  select e.seq,t.token from public.connect_requests r
    join lateral (select seq from public.connect_events where request_id=r.id and status='routed' order by seq desc limit 1) e on true
    join public.connect_push_tokens t on t.uid=r.recipient and t.expires_at>now()
    where r.status='routed' and r.routed_at>now()-interval '10 minutes'
  on conflict do nothing;
  return query with eligible as (
    select j.event_seq,j.token from public.connect_push_jobs j join public.connect_events e on e.seq=j.event_seq
      join public.connect_requests r on r.id=e.request_id join public.connect_push_tokens t on t.token=j.token
    where j.accepted_at is null and j.attempts<3 and j.locked_until<=now() and r.status='routed'
      and r.recipient=t.uid and t.expires_at>now() and r.routed_at>now()-interval '10 minutes'
      and j.event_seq=(select max(ee.seq) from public.connect_events ee where ee.request_id=r.id and ee.status='routed')
    order by j.event_seq limit 25 for update of j skip locked
  ) update public.connect_push_jobs j set attempts=j.attempts+1,locked_until=now()+interval '1 minute'
      from eligible x where j.event_seq=x.event_seq and j.token=x.token returning j.event_seq,j.token;
end $$;
create or replace function public.connect_push_result(p_event bigint,p_token text,p_result text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_result='invalid_token' then delete from public.connect_push_tokens where token=p_token;
  elsif p_result='accepted' then update public.connect_push_jobs set accepted_at=now() where event_seq=p_event and token=p_token;
  end if;
end $$;
revoke all on function public.connect_push_register(text),public.connect_push_remove(text),public.connect_push_claim(),public.connect_push_result(bigint,text,text) from public,anon,authenticated;
grant execute on function public.connect_push_register(text),public.connect_push_remove(text) to authenticated;
grant execute on function public.connect_push_claim(),public.connect_push_result(bigint,text,text) to service_role;
commit;
