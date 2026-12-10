create or replace function private.zoom_can_read_coaching_ack(p_record uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.zoom_can_oversee_team() and exists(select 1 from public.zoom_team_operations o where o.id=p_record and o.kind='coaching' and o.actor_id=auth.uid())
$$;
revoke all on function private.zoom_can_read_coaching_ack(uuid) from public,anon;
grant execute on function private.zoom_can_read_coaching_ack(uuid) to authenticated;
create policy "coaching sender reads acknowledgement" on public.zoom_team_operations for select to authenticated using (kind='coaching_ack' and private.zoom_can_read_coaching_ack(record_id));
