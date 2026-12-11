-- Allow signed-in members to add announcements and activities.
-- Existing update/delete policies remain administrator-only.

grant insert on public.announcements to authenticated;
drop policy if exists "authenticated members can create announcements" on public.announcements;
create policy "authenticated members can create announcements"
on public.announcements for insert to authenticated
with check (auth.uid() is not null);

grant insert on public.activities to authenticated;
drop policy if exists "authenticated members can create current-term activities" on public.activities;
create policy "authenticated members can create current-term activities"
on public.activities for insert to authenticated
with check (
  auth.uid() is not null
  and exists (
    select 1 from public.terms term
    where term.id = activities.term_id and term.is_current
  )
);
