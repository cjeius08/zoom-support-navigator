-- Lead operational access is deliberately separate from existing admin APIs.
-- No existing RLS policy, private feedback thread, or original note is changed.
create or replace function private.zoom_can_oversee_team() returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and private.zoom_has_valid_access() and exists (
  select 1 from public.zoom_profiles p where p.id=auth.uid() and p.status='active'
  and (p.role='creator_admin' or (p.role='agent' and p.workspace_role='lead'))
 );
$$;
revoke all on function private.zoom_can_oversee_team() from public,anon;
grant execute on function private.zoom_can_oversee_team() to authenticated;

create or replace function private.zoom_team_snapshot(p_members uuid[],p_start timestamptz,p_end timestamptz)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.zoom_can_oversee_team() then raise exception 'Lead access required' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_start>=p_end then raise exception 'Invalid date range'; end if;
 return jsonb_build_object(
 'members',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'username',p.username,'workspace_role',p.workspace_role,'status',p.status,'state',s.state,'last_heartbeat',s.last_heartbeat,'last_interaction',s.last_interaction) order by p.username) from public.zoom_profiles p left join public.zoom_presence s on s.user_id=p.id where p.role='agent'),'[]'::jsonb),
 'usage',coalesce((select jsonb_agg(to_jsonb(u)) from (select e.user_id,e.event_type,count(*) as count from public.zoom_usage_events e join public.zoom_profiles p on p.id=e.user_id and p.role='agent' where e.created_at>=p_start and e.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or e.user_id=any(p_members)) group by e.user_id,e.event_type) u),'[]'::jsonb),
 'notes',coalesce((select jsonb_agg(to_jsonb(n)) from (select n.id,n.user_id,n.caller_ref,n.device,n.outcome,n.draft,n.created_at,n.updated_at,n.expires_at from public.zoom_call_notes n join public.zoom_profiles p on p.id=n.user_id and p.role='agent' where n.expires_at>now() and n.created_at>=p_start and n.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or n.user_id=any(p_members)) order by n.created_at desc,n.id limit 501) n),'[]'::jsonb),
 'feedback',coalesce((select jsonb_agg(to_jsonb(f)) from (select f.id,f.reporter_user_id,f.type,f.status,f.page_label,f.what_noticed,f.suggested_change,f.created_at from public.zoom_feedback_reports f join public.zoom_profiles p on p.id=f.reporter_user_id and p.role='agent' where f.deleted_at is null and f.created_at>=p_start and f.created_at<p_end and (coalesce(cardinality(p_members),0)=0 or f.reporter_user_id=any(p_members)) order by f.created_at desc,f.id limit 501) f),'[]'::jsonb));
end; $$;
revoke all on function private.zoom_team_snapshot(uuid[],timestamptz,timestamptz) from public,anon;
grant execute on function private.zoom_team_snapshot(uuid[],timestamptz,timestamptz) to authenticated;
create or replace function public.zoom_team_snapshot(p_members uuid[],p_start timestamptz,p_end timestamptz)
returns jsonb language sql stable security invoker set search_path='' as $$
 select private.zoom_team_snapshot(p_members,p_start,p_end);
$$;
revoke all on function public.zoom_team_snapshot(uuid[],timestamptz,timestamptz) from public,anon;
grant execute on function public.zoom_team_snapshot(uuid[],timestamptz,timestamptz) to authenticated;

create table public.zoom_team_operations (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null default auth.uid(),
 subject_id uuid,
 record_id uuid,
 kind text not null check (kind in ('coaching','coaching_ack','followup','feedback_review','announcement_draft','announcement_published','suggestion','suggestion_review','note_review')),
 status text not null default '',
 title text not null default '' check (char_length(title)<=180),
 body text not null default '' check (char_length(body)<=4000),
 created_at timestamptz not null default now()
);
alter table public.zoom_team_operations enable row level security;
revoke all on public.zoom_team_operations from public,anon,authenticated;
grant select on public.zoom_team_operations to authenticated;
grant insert (subject_id,record_id,kind,status,title,body) on public.zoom_team_operations to authenticated;
create index zoom_team_operations_subject_idx on public.zoom_team_operations(subject_id,created_at desc);
create index zoom_team_operations_record_idx on public.zoom_team_operations(record_id,created_at desc);
create unique index zoom_team_coaching_ack_once on public.zoom_team_operations(record_id,actor_id) where kind='coaching_ack';
create unique index zoom_team_publish_once on public.zoom_team_operations(record_id) where kind='announcement_published' and record_id is not null;

create policy "team operation read" on public.zoom_team_operations for select to authenticated using (
 (select private.zoom_has_valid_access()) and (
 (select private.zoom_is_creator_admin()) or
 (actor_id=(select auth.uid()) and (kind in ('suggestion','coaching_ack') or (select private.zoom_can_oversee_team()))) or
 (kind='announcement_published' and (subject_id is null or subject_id=(select auth.uid()))) or
 (kind in ('coaching','coaching_ack','followup','suggestion_review') and subject_id=(select auth.uid())) or
 ((select private.zoom_can_oversee_team()) and kind in ('followup','feedback_review','note_review','announcement_published'))
 ));
-- Coaching remains private to the author, recipient and creator admin; drafts
-- likewise remain with the author/admin. Existing feedback DMs stay untouched.
create or replace function private.zoom_team_operation_allowed(k text,s uuid,r uuid,st text,t text,b text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare overseer boolean; target_ok boolean;
begin
 if auth.uid() is null or not private.zoom_has_valid_access() then return false; end if;
 overseer:=private.zoom_can_oversee_team();
 target_ok:=s is not null and exists(select 1 from public.zoom_profiles p where p.id=s and p.role='agent' and p.status='active');
 if k='suggestion' then return s=auth.uid() and r is null and st='submitted' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='coaching_ack' then return s=auth.uid() and st='acknowledged' and t='' and b='' and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='coaching' and o.subject_id=auth.uid()); end if;
 if not overseer then return false; end if;
 if k='coaching' then return target_ok and r is null and st='' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k in ('followup','note_review') then
  return target_ok and exists(select 1 from public.zoom_call_notes n where n.id=r and n.user_id=s and n.expires_at>now() and (k='note_review' or n.outcome='Follow-Up Required'))
   and ((k='followup' and st in ('open','in_progress','done')) or (k='note_review' and st='reviewed')) and length(trim(b))>0;
 end if;
 if k='feedback_review' then return target_ok and st='reviewed' and length(trim(b))>0 and exists(select 1 from public.zoom_feedback_reports f where f.id=r and f.reporter_user_id=s and f.deleted_at is null); end if;
 if k='announcement_draft' then return (s is null or target_ok) and r is null and st='draft' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='announcement_published' then return (s is null or target_ok) and st='published' and length(trim(t))>0 and length(trim(b))>0 and (r is null or exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='announcement_draft' and (o.actor_id=auth.uid() or private.zoom_is_creator_admin()) and o.subject_id is not distinct from s and o.title=t and o.body=b)); end if;
 if k='suggestion_review' then return private.zoom_is_creator_admin() and st in ('reviewed','accepted','declined') and length(trim(b))>0 and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='suggestion' and o.actor_id=s); end if;
 return false;
end; $$;
revoke all on function private.zoom_team_operation_allowed(text,uuid,uuid,text,text,text) from public,anon;
grant execute on function private.zoom_team_operation_allowed(text,uuid,uuid,text,text,text) to authenticated;
create policy "validated append only team operations" on public.zoom_team_operations for insert to authenticated with check (
 actor_id=(select auth.uid()) and private.zoom_team_operation_allowed(kind,subject_id,record_id,status,title,body)
);
-- No client UPDATE/DELETE grants or policies. Every operational action is an
-- immutable author/time-stamped record. Existing admin-only functions unchanged.
