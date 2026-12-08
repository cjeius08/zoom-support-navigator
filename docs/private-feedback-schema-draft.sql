-- REVIEW DRAFT ONLY: not a migration, not applied to production.
-- Validate on Ozzie staging and generate a tracked migration before release.
begin;

create function private.zoom_valid_private_files(files jsonb, recipient uuid, sender uuid)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  item jsonb;
  bytes bigint;
  total bigint := 0;
  seen text[] := array[]::text[];
  object_path text;
begin
  if files is null or jsonb_typeof(files) <> 'array' then return false; end if;
  if jsonb_array_length(files) > 10 then return false; end if;
  for item in select value from jsonb_array_elements(files) loop
    if jsonb_typeof(item) <> 'object' or jsonb_typeof(item->'size') is distinct from 'number'
       or jsonb_typeof(item->'path') is distinct from 'string'
       or jsonb_typeof(item->'name') is distinct from 'string'
       or jsonb_typeof(item->'type') is distinct from 'string' then return false; end if;
    if (item->>'size') !~ '^[0-9]{1,8}$' then return false; end if;
    bytes := (item->>'size')::bigint;
    object_path := item->>'path';
    if bytes < 1 or bytes > 10485760 or length(item->>'name') not between 1 and 255
       or length(item->>'type') > 200 or recipient is null or sender is null
       or object_path !~ ('^' || recipient::text || '/' || sender::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
       or object_path = any(seen) then return false; end if;
    seen := array_append(seen, object_path);
    total := total + bytes;
  end loop;
  return total <= 52428800;
end;
$$;
revoke all on function private.zoom_valid_private_files(jsonb,uuid,uuid) from public;
grant execute on function private.zoom_valid_private_files(jsonb,uuid,uuid) to authenticated;

alter table public.zoom_feedback_reports add column attachments jsonb not null default '[]'::jsonb
  check (private.zoom_valid_private_files(attachments, reporter_user_id, reporter_user_id));

create table public.zoom_private_feedback_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.zoom_profiles(id) on delete cascade,
  sender_user_id uuid not null references public.zoom_profiles(id) on delete cascade,
  feedback_id uuid references public.zoom_feedback_reports(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (private.zoom_valid_private_files(attachments, recipient_user_id, sender_user_id)),
  check (length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0)
);
create index zoom_private_messages_thread_idx
on public.zoom_private_feedback_messages (recipient_user_id, feedback_id, created_at desc);
alter table public.zoom_private_feedback_messages enable row level security;
revoke all on public.zoom_private_feedback_messages from public, anon, authenticated;
grant select on public.zoom_private_feedback_messages to authenticated;
grant insert (recipient_user_id,sender_user_id,feedback_id,body,attachments) on public.zoom_private_feedback_messages to authenticated;

create policy "private messages participant read" on public.zoom_private_feedback_messages
for select to authenticated using (
  private.zoom_is_creator_admin()
  or (private.zoom_has_valid_access() and recipient_user_id = (select auth.uid()))
);
create policy "private messages participant send" on public.zoom_private_feedback_messages
for insert to authenticated with check (
  sender_user_id = (select auth.uid())
  and (private.zoom_is_creator_admin()
       or (private.zoom_has_valid_access() and recipient_user_id = (select auth.uid())))
  and (feedback_id is null or exists (
    select 1 from public.zoom_feedback_reports report
    where report.id = feedback_id and report.reporter_user_id = recipient_user_id
  ))
);

-- Private bucket: no public URL, no MIME allowlist. Files are downloaded,
-- not executed or embedded. Actual storage limit must also be checked.
insert into storage.buckets (id,name,public,file_size_limit)
values ('zoom-private-feedback','zoom-private-feedback',false,10485760);

create policy "private feedback file read" on storage.objects for select to authenticated
using (
  bucket_id = 'zoom-private-feedback'
  and (private.zoom_is_creator_admin()
       or (private.zoom_has_valid_access() and (storage.foldername(name))[1] = (select auth.uid())::text))
);
create policy "private feedback file upload" on storage.objects for insert to authenticated
with check (
  bucket_id = 'zoom-private-feedback'
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and (private.zoom_is_creator_admin()
       or (private.zoom_has_valid_access() and (storage.foldername(name))[1] = (select auth.uid())::text))
);
-- Only uploader may clean up unreferenced uploads. No replacement or
-- deletion of files already linked to a report or message through the client.
create policy "private feedback orphan cleanup" on storage.objects for delete to authenticated
using (
  bucket_id = 'zoom-private-feedback'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and (private.zoom_is_creator_admin() or private.zoom_has_valid_access())
  and not exists (select 1 from public.zoom_feedback_reports r
    where r.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
  and not exists (select 1 from public.zoom_private_feedback_messages m
    where m.attachments @> jsonb_build_array(jsonb_build_object('path',storage.objects.name)))
);
commit;
