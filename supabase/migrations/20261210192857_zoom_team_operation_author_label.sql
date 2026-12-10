create or replace function private.zoom_team_actor_name() returns text language sql stable security definer set search_path='' as $$ select coalesce((select p.username::text from public.zoom_profiles p where p.id=auth.uid()),'Workspace account') $$;
revoke all on function private.zoom_team_actor_name() from public,anon;
grant execute on function private.zoom_team_actor_name() to authenticated;
alter table public.zoom_team_operations add column actor_name text not null default private.zoom_team_actor_name();
-- Column-specific insert grants remain unchanged; actor_name is server generated.
