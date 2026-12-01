-- TypeGhoda: run this once in Supabase > SQL Editor > New query.
-- Game passwords are hashed by the Node server; email-based Supabase Auth is not used.
begin;
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.player_sessions (
  token_hash text primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists player_sessions_expiry on public.player_sessions(expires_at);
create table if not exists public.friendships (
  player_id uuid not null references public.players(id) on delete cascade,
  friend_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id),
  check (player_id <> friend_id)
);
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_player uuid not null references public.players(id) on delete cascade,
  to_player uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (from_player <> to_player)
);
create unique index if not exists one_friend_request_per_pair
  on public.friend_requests(least(from_player,to_player),greatest(from_player,to_player));

-- These tables are accessible only from the game's trusted backend.
alter table public.players enable row level security;
alter table public.player_sessions enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_requests enable row level security;
revoke all on public.players, public.player_sessions, public.friendships, public.friend_requests from anon, authenticated;
grant all on public.players, public.player_sessions, public.friendships, public.friend_requests to service_role;

-- Accepting a request creates both friendship rows in one transaction.
create or replace function public.game_respond_friend_request(
  p_player uuid, p_request uuid, p_accept boolean
) returns void language plpgsql security invoker set search_path = public as $$
declare request_row public.friend_requests%rowtype;
begin
  select * into request_row from public.friend_requests
    where id=p_request and to_player=p_player for update;
  if not found then raise exception 'This request is no longer available.'; end if;
  if p_accept then
    insert into public.friendships(player_id,friend_id)
      values(request_row.from_player,request_row.to_player),
            (request_row.to_player,request_row.from_player)
      on conflict do nothing;
  end if;
  delete from public.friend_requests where id=p_request;
end;
$$;
revoke all on function public.game_respond_friend_request(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.game_respond_friend_request(uuid,uuid,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
