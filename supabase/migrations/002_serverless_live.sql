-- Vercel + the EXISTING Supabase project. Adds shared live state; preserves accounts/friends.
begin;
create table if not exists public.game_live_state (
  key text primary key,
  value jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
create index if not exists game_live_state_updated on public.game_live_state(updated_at);
alter table public.game_live_state enable row level security;
revoke all on public.game_live_state from public, anon, authenticated;
grant all on public.game_live_state to service_role;

-- Compare-and-swap prevents simultaneous Vercel instances overwriting each other's inputs/invites.
-- Starting a race and moving its members out of the lobby is one database transaction.
create or replace function public.game_live_cas(
  p_key text, p_version bigint, p_value jsonb, p_race jsonb default null
) returns boolean language plpgsql security invoker set search_path = public as $$
declare changed bigint;
begin
  if p_key <> 'lobby' and p_key !~ '^race:[a-f0-9-]{36}$' then
    raise exception 'Invalid live state key';
  end if;
  if p_version = 0 then
    insert into public.game_live_state(key,value) values(p_key,p_value)
      on conflict do nothing returning version into changed;
  else
    update public.game_live_state set value=p_value,version=version+1,updated_at=now()
      where key=p_key and version=p_version returning version into changed;
  end if;
  if changed is null then return false; end if;
  if p_race is not null then
    if p_key <> 'lobby' then raise exception 'Only lobby can create a race'; end if;
    insert into public.game_live_state(key,value) values('race:'||(p_race->>'id'),p_race);
  end if;
  delete from public.game_live_state where key like 'race:%' and updated_at < now()-interval '1 day';
  return true;
end;
$$;

-- One scoped read for the lobby and this player's friends/requests. Never returns password hashes.
create or replace function public.game_live_context(p_player uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'lobby',coalesce((select jsonb_build_object('value',value,'version',version)
      from public.game_live_state where key='lobby'),'{"version":0,"value":null}'::jsonb),
    'users',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'key',p.username_key,'name',p.username,
      'friends',coalesce((select jsonb_agg(f.friend_id) from public.friendships f where f.player_id=p.id),'[]'::jsonb)
    )) from public.players p where p.id=p_player
      or p.id in (select friend_id from public.friendships where player_id=p_player)
      or p.id in (select from_player from public.friend_requests where to_player=p_player)
      or p.id in (select to_player from public.friend_requests where from_player=p_player)),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'from',r.from_player,'to',r.to_player))
      from public.friend_requests r where r.from_player=p_player or r.to_player=p_player),'[]'::jsonb)
  );
$$;
revoke all on function public.game_live_cas(text,bigint,jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.game_live_context(uuid) from public, anon, authenticated;
grant execute on function public.game_live_cas(text,bigint,jsonb,jsonb) to service_role;
grant execute on function public.game_live_context(uuid) to service_role;
notify pgrst, 'reload schema';
commit;
