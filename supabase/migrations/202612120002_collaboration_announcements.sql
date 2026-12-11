-- Complete announcement publishing and member-based cross-department collaboration.
alter table public.announcements
  add column if not exists is_published boolean not null default true;

drop policy if exists "public visitors can read announcements" on public.announcements;
create policy "public visitors can read published announcements"
on public.announcements for select to anon using (is_published = true);

create or replace function public.is_active_collaboration_member(target_department text, target_activity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members member
    join public.activities activity on activity.id = target_activity_id and activity.term_id = member.term_id
    where member.profile_id = auth.uid()
      and member.is_active
      and lower(trim(coalesce(member.department_role, ''))) = lower(trim(target_department))
  );
$$;
revoke all on function public.is_active_collaboration_member(text, uuid) from public;
grant execute on function public.is_active_collaboration_member(text, uuid) to authenticated;

create policy "owner department members can create collaboration requests"
on public.collaboration_requests for insert to authenticated
with check (
  public.is_admin()
  or public.is_active_collaboration_member(owner_department, activity_id)
);

create policy "involved department members can update collaboration requests"
on public.collaboration_requests for update to authenticated
using (
  public.is_admin()
  or public.is_active_collaboration_member(owner_department, activity_id)
  or public.is_active_collaboration_member(support_department, activity_id)
)
with check (
  public.is_admin()
  or public.is_active_collaboration_member(owner_department, activity_id)
  or public.is_active_collaboration_member(support_department, activity_id)
);

create or replace function public.guard_collaboration_request_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.activity_id is distinct from old.activity_id
    or new.owner_department is distinct from old.owner_department
    or new.support_department is distinct from old.support_department
    or new.description is distinct from old.description
    or new.requested_date is distinct from old.requested_date then
    raise exception 'Collaboration request details cannot be changed after creation.';
  end if;
  return new;
end;
$$;
create trigger collaboration_request_identity_guard
before update on public.collaboration_requests
for each row execute function public.guard_collaboration_request_identity();

