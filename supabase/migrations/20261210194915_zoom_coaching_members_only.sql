-- Coaching recipients must be active regular members, not leads or admin.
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
 target_ok:=s is not null and exists(select 1 from public.zoom_profiles p where p.id=s and p.role='agent' and p.status='active');
 if k='suggestion' then return s=auth.uid() and r is null and st='submitted' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='coaching_ack' then return s=auth.uid() and st='acknowledged' and t='' and b='' and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='coaching' and o.subject_id=auth.uid()); end if;
 if not overseer then return false; end if;
 if k='coaching' then return target_ok and exists(select 1 from public.zoom_profiles p where p.id=s and p.workspace_role='member') and r is null and st='' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k in ('followup','note_review') then
  return target_ok and exists(select 1 from public.zoom_call_notes n where n.id=r and n.user_id=s and n.expires_at>now() and (k='note_review' or n.outcome='Follow-Up Required'))
   and ((k='followup' and st in ('open','in_progress','done')) or (k='note_review' and st='reviewed')) and length(trim(b))>0;
 end if;
 if k='feedback_review' then return target_ok and st='reviewed' and length(trim(b))>0 and exists(select 1 from public.zoom_feedback_reports f where f.id=r and f.reporter_user_id=s and f.deleted_at is null); end if;
 if k='announcement_draft' then return (s is null or target_ok) and r is null and st='draft' and length(trim(t))>0 and length(trim(b))>0; end if;
 if k='announcement_published' then return (s is null or target_ok) and st='published' and length(trim(t))>0 and length(trim(b))>0 and (r is null or exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='announcement_draft' and (o.actor_id=auth.uid() or private.zoom_is_creator_admin()) and o.subject_id is not distinct from s and o.title=t and o.body=b)); end if;
 if k='suggestion_review' then return private.zoom_is_creator_admin() and st in ('reviewed','accepted','declined') and length(trim(b))>0 and exists(select 1 from public.zoom_team_operations o where o.id=r and o.kind='suggestion' and o.actor_id=s); end if;
 return false;
end; $function$;
