-- READ ONLY: run in the existing project's Supabase SQL Editor.
-- Game accounts use public.players, not Authentication > Users.
-- password_hash is a one-way scrypt hash; it is not the original password.
select id, username, created_at, password_hash
from public.players
order by created_at desc;

-- Saved, unexpired login sessions. A valid session does not mean the browser is currently online.
-- Session token hashes are intentionally omitted from this display query.
select p.username, s.created_at as logged_in_at, s.expires_at
from public.player_sessions s
join public.players p on p.id = s.player_id
where s.expires_at > now()
order by s.created_at desc;
