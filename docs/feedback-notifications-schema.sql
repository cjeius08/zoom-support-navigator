begin;
alter table public.zoom_feedback_reports add column deleted_at timestamptz, add column deleted_by uuid references public.zoom_profiles(id) on delete set null;
create policy "active member reports only" on public.zoom_feedback_reports as restrictive for select to authenticated using (deleted_at is null or private.zoom_is_creator_admin());
create policy "new reports cannot be deleted" on public.zoom_feedback_reports as restrictive for insert to authenticated with check (deleted_at is null and deleted_by is null);
create policy "active member message threads only" on public.zoom_private_feedback_messages as restrictive for select to authenticated using (feedback_id is null or private.zoom_is_creator_admin() or exists(select 1 from public.zoom_feedback_reports r where r.id=feedback_id and r.deleted_at is null));
create policy "no replies to deleted reports" on public.zoom_private_feedback_messages as restrictive for insert to authenticated with check (feedback_id is null or exists(select 1 from public.zoom_feedback_reports r where r.id=feedback_id and r.deleted_at is null));

create table public.zoom_feedback_notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.zoom_profiles(id) on delete cascade,
 actor_id uuid references public.zoom_profiles(id) on delete set null,
 actor_name text not null,
 kind text not null check(kind in ('new_feedback','feedback_reply','direct_message','status_changed')),
 feedback_id uuid references public.zoom_feedback_reports(id) on delete cascade,
 conversation_user_id uuid not null references public.zoom_profiles(id) on delete cascade,
 message_id uuid references public.zoom_private_feedback_messages(id) on delete cascade,
 detail text not null default '',
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index zoom_feedback_notifications_user_idx on public.zoom_feedback_notifications(user_id,created_at desc);
create index zoom_feedback_notifications_unread_idx on public.zoom_feedback_notifications(user_id) where read_at is null;
alter table public.zoom_feedback_notifications enable row level security;
revoke all on public.zoom_feedback_notifications from public,anon,authenticated;
grant select on public.zoom_feedback_notifications to authenticated;
grant update(read_at) on public.zoom_feedback_notifications to authenticated;
create policy "own notifications read" on public.zoom_feedback_notifications for select to authenticated using(user_id=(select auth.uid()) and private.zoom_has_valid_access() and (feedback_id is null or exists(select 1 from public.zoom_feedback_reports r where r.id=feedback_id and r.deleted_at is null)));
create policy "own notifications mark read" on public.zoom_feedback_notifications for update to authenticated using(user_id=(select auth.uid()) and private.zoom_has_valid_access() and (feedback_id is null or exists(select 1 from public.zoom_feedback_reports r where r.id=feedback_id and r.deleted_at is null))) with check(user_id=(select auth.uid()) and private.zoom_has_valid_access());

create function private.zoom_notify_feedback_event() returns trigger language plpgsql security definer set search_path='' as $$
declare actor_label text; sender_role text;
begin
 if TG_TABLE_NAME='zoom_feedback_reports' then
   if TG_OP='INSERT' then
     select username::text into actor_label from public.zoom_profiles where id=new.reporter_user_id;
     insert into public.zoom_feedback_notifications(user_id,actor_id,actor_name,kind,feedback_id,conversation_user_id,detail)
     select id,new.reporter_user_id,coalesce(actor_label,'Member'),'new_feedback',new.id,new.reporter_user_id,'A new feedback report was submitted.'
     from public.zoom_profiles where role='creator_admin' and status='active' and id<>new.reporter_user_id;
   elsif new.status is distinct from old.status and new.deleted_at is null and new.reporter_user_id is distinct from auth.uid() then
     insert into public.zoom_feedback_notifications(user_id,actor_id,actor_name,kind,feedback_id,conversation_user_id,detail)
     select new.reporter_user_id,auth.uid(),'Workspace admin','status_changed',new.id,new.reporter_user_id,new.status
     where new.reporter_user_id is not null;
   end if;
 else
   select username::text,role into actor_label,sender_role from public.zoom_profiles where id=new.sender_user_id;
   if sender_role='creator_admin' then
     insert into public.zoom_feedback_notifications(user_id,actor_id,actor_name,kind,feedback_id,conversation_user_id,message_id,detail)
     select new.recipient_user_id,new.sender_user_id,'Workspace admin',case when new.feedback_id is null then 'direct_message' else 'feedback_reply' end,new.feedback_id,new.recipient_user_id,new.id,'You received a private message.'
     where new.recipient_user_id<>new.sender_user_id;
   else
     insert into public.zoom_feedback_notifications(user_id,actor_id,actor_name,kind,feedback_id,conversation_user_id,message_id,detail)
     select id,new.sender_user_id,coalesce(actor_label,'Member'),case when new.feedback_id is null then 'direct_message' else 'feedback_reply' end,new.feedback_id,new.recipient_user_id,new.id,'A member sent a private message.'
     from public.zoom_profiles where role='creator_admin' and status='active' and id<>new.sender_user_id;
   end if;
 end if;
 return new;
end $$;
revoke all on function private.zoom_notify_feedback_event() from public,anon,authenticated;
create trigger zoom_feedback_notify_report after insert or update of status on public.zoom_feedback_reports for each row execute function private.zoom_notify_feedback_event();
create trigger zoom_feedback_notify_message after insert on public.zoom_private_feedback_messages for each row execute function private.zoom_notify_feedback_event();
commit;
