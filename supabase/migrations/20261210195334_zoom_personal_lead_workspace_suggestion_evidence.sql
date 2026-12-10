-- Personal lead operational histories, plus private suggestion evidence.
create or replace function private.zoom_is_regular_member() returns boolean language sql stable security definer set search_path='' as $$
 select private.zoom_has_valid_access() and exists(select 1 from public.zoom_profiles p where p.id=auth.uid() and p.role='agent' and p.workspace_role='member' and p.status='active')
$$;
revoke all on function private.zoom_is_regular_member() from public,anon;
grant execute on function private.zoom_is_regular_member() to authenticated;

-- Restrictive policy ANDs existing permissive policies; no broadened access.
create policy "personal team operation isolation" on public.zoom_team_operations as restrictive for select to authenticated using (
 (select private.zoom_has_valid_access()) and (
 (select private.zoom_is_creator_admin()) or actor_id=(select auth.uid()) or
 (kind='suggestion_review' and subject_id=(select auth.uid())) or
 (kind='coaching_ack' and private.zoom_can_read_coaching_ack(record_id)) or
 ((select private.zoom_is_regular_member()) and (
  (kind in ('coaching','coaching_ack','followup') and subject_id=(select auth.uid())) or
  (kind='announcement_published' and (subject_id is null or subject_id=(select auth.uid())))
 ))
 ));
-- Keep team oversight for regular members; never expose another lead's own
-- activity, call notes, feedback, or personal reports to a lead.
CREATE OR REPLACE FUNCTION private.zoom_team_snapshot(p_members uuid[], p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not private.zoom_can_oversee_team() then raise exception 'Lead access required' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_start>=p_end then raise exception 'Invalid date range'; end if;
 return jsonb_build_object(
 'members',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'username',p.username,'workspace_role',p.workspace_role,'status',p.status,'state',s.state,'last_heartbeat',s.last_heartbeat,'last_interaction',s.last_interaction) order by p.username) from public.zoom_profiles p left join public.zoom_presence s on s.user_id=p.id where p.role='agent' and (private.zoom_is_creator_admin() or p.workspace_role='member' or p.id=auth.uid())),'[]'::jsonb),
 'usage',coalesce((select jsonb_agg(to_jsonb(u)) from (select e.user_id,e.event_type,count(*) as count from public.zoom_usage_events e join public.zoom_profiles p on p.id=e.user_id and p.role='agent' and (private.zoom_is_creator_admin() or p.workspace_role='member' or p.id=auth.uid()) where e.created_at>=p_start and e.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or e.user_id=any(p_members)) group by e.user_id,e.event_type) u),'[]'::jsonb),
 'notes',coalesce((select jsonb_agg(to_jsonb(n)) from (select n.id,n.user_id,n.caller_ref,n.device,n.outcome,n.draft,n.created_at,n.updated_at,n.expires_at from public.zoom_call_notes n join public.zoom_profiles p on p.id=n.user_id and p.role='agent' and (private.zoom_is_creator_admin() or p.workspace_role='member' or p.id=auth.uid()) where n.expires_at>now() and n.created_at>=p_start and n.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or n.user_id=any(p_members)) order by n.created_at desc,n.id limit 501) n),'[]'::jsonb),
 'feedback',coalesce((select jsonb_agg(to_jsonb(f)) from (select f.id,f.reporter_user_id,f.type,f.status,f.page_label,f.what_noticed,f.suggested_change,f.created_at from public.zoom_feedback_reports f join public.zoom_profiles p on p.id=f.reporter_user_id and p.role='agent' and (private.zoom_is_creator_admin() or p.workspace_role='member' or p.id=auth.uid()) where f.deleted_at is null and f.created_at>=p_start and f.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or f.reporter_user_id=any(p_members)) order by f.created_at desc,f.id limit 501) f),'[]'::jsonb));
end; $function$;

CREATE OR REPLACE FUNCTION private.zoom_team_operation_allowed(k text, s uuid, r uuid, st text, t text, b text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare overseer boolean; target_ok boolean;
begin
 if auth.uid() is null or not private.zoom_has_valid_access() then return false; end if;
 overseer:=private.zoom_can_oversee_team();
 target_ok:=s is not null and exists(select 1 from public.zoom_profiles p where p.id=s and p.role='agent' and p.status='active' and (private.zoom_is_creator_admin() or p.workspace_role='member' or p.id=auth.uid()));
 if k='suggestion' then return s=auth.uid() and r is null and st='submitted' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='coaching_ack' then return s=auth.uid() and st='acknowledged' and t='' and b='' and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='coaching' and o.subject_id=auth.uid()); end if;
 if not overseer then return false; end if;
 if k='coaching' then return target_ok and exists(select 1 from public.zoom_profiles p where p.id=s and p.workspace_role='member') and r is null and st='' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k in ('followup','note_review') then
  return target_ok and exists(select 1 from public.zoom_call_notes n where n.id=r and n.user_id=s and n.expires_at>now() and (k='note_review' or n.outcome='Follow-Up Required'))
   and ((k='followup' and st in ('open','in_progress','done')) or (k='note_review' and st='reviewed')) and length(trim(b))>0;
 end if;
 if k='feedback_review' then return target_ok and st='reviewed' and length(trim(b))>0 and exists(select 1 from public.zoom_feedback_reports f where f.id=r and f.reporter_user_id=s and f.deleted_at is null); end if;
 if k='announcement_draft' then return (s is null or (target_ok and (private.zoom_is_creator_admin() or exists(select 1 from public.zoom_profiles p where p.id=s and p.workspace_role='member')))) and r is null and st='draft' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='announcement_published' then return (s is null or (target_ok and (private.zoom_is_creator_admin() or exists(select 1 from public.zoom_profiles p where p.id=s and p.workspace_role='member')))) and st='published' and length(trim(t))>0 and length(trim(b))>0 and (r is null or exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='announcement_draft' and (o.actor_id=auth.uid() or private.zoom_is_creator_admin()) and o.subject_id is not distinct from s and o.title=t and o.body=b)); end if;
 if k='suggestion_review' then return private.zoom_is_creator_admin() and st in ('reviewed','accepted','declined') and length(trim(b))>0 and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='suggestion' and o.actor_id=s); end if;
 return false;
end; $function$;


alter table public.zoom_team_operations add column attachments jsonb not null default '[]'::jsonb, add column reference_links text[] not null default '{}'::text[];
grant insert (attachments,reference_links) on public.zoom_team_operations to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('zoom-suggestion-evidence','zoom-suggestion-evidence',false,10485760);
create policy "suggestion file owner admin read" on storage.objects for select to authenticated using (
 bucket_id='zoom-suggestion-evidence' and (private.zoom_is_creator_admin() or (private.zoom_has_valid_access() and (storage.foldername(name))[1]=auth.uid()::text)));
create policy "suggestion file owner upload" on storage.objects for insert to authenticated with check (
 bucket_id='zoom-suggestion-evidence' and private.zoom_has_valid_access() and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$' and (storage.foldername(name))[1]=auth.uid()::text);
create or replace function private.zoom_suggestion_file_unlinked(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select private.zoom_has_valid_access() and split_part(p_path,'/',1)=auth.uid()::text and not exists(select 1 from public.zoom_team_operations o where o.attachments @> jsonb_build_array(jsonb_build_object('path',p_path)))
$$;
revoke all on function private.zoom_suggestion_file_unlinked(text) from public,anon;
grant execute on function private.zoom_suggestion_file_unlinked(text) to authenticated;
create policy "suggestion orphan cleanup" on storage.objects for delete to authenticated using (
 bucket_id='zoom-suggestion-evidence' and private.zoom_suggestion_file_unlinked(name));
create or replace function private.zoom_suggestion_evidence_valid(k text,files jsonb,links text[]) returns boolean language plpgsql stable security definer set search_path='' as $$
declare item jsonb; total bigint:=0; actual bigint; path text; link text;
begin
 if not private.zoom_has_valid_access() or files is null or links is null or jsonb_typeof(files)<>'array' then return false; end if;
 if k<>'suggestion' then return files='[]'::jsonb and cardinality(links)=0; end if;
 if jsonb_array_length(files)>10 or cardinality(links)>10 then return false; end if;
 foreach link in array links loop
  if link is null or length(link)>2048 or link !~ '^https://[^[:space:]/]+[^[:space:]]*$' then return false; end if;
 end loop;
 if (select count(distinct f->>'path') from jsonb_array_elements(files) f)<>jsonb_array_length(files) then return false; end if;
 for item in select value from jsonb_array_elements(files) loop
  path:=item->>'path';
  if path is null or path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$' or split_part(path,'/',1)<>auth.uid()::text or coalesce(length(item->>'name'),0) not between 1 and 255 then return false; end if;
  select (o.metadata->>'size')::bigint into actual from storage.objects o where o.bucket_id='zoom-suggestion-evidence' and o.name=path;
  if actual is null or actual not between 1 and 10485760 or (item->>'size')::bigint is distinct from actual then return false; end if;
  total:=total+actual;
 end loop;
 return total<=52428800;
exception when others then return false;
end; $$;
revoke all on function private.zoom_suggestion_evidence_valid(text,jsonb,text[]) from public,anon;
grant execute on function private.zoom_suggestion_evidence_valid(text,jsonb,text[]) to authenticated;
create policy "private suggestion evidence validation" on public.zoom_team_operations as restrictive for insert to authenticated with check (private.zoom_suggestion_evidence_valid(kind,attachments,reference_links));
