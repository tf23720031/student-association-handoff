-- Allow public visitors to browse published association content without member PII.
-- Member profiles, membership records, and individual assignments remain unavailable to anon.

grant select on public.terms, public.activities, public.phases, public.tasks,
  public.task_dependencies, public.task_checklist_items, public.activity_schedule_items,
  public.equipment, public.document_links, public.announcements
to anon;

create policy "public visitors can read terms"
on public.terms for select to anon using (true);
create policy "public visitors can read activities"
on public.activities for select to anon using (true);
create policy "public visitors can read phases"
on public.phases for select to anon using (true);
create policy "public visitors can read tasks"
on public.tasks for select to anon using (true);
create policy "public visitors can read task dependencies"
on public.task_dependencies for select to anon using (true);
create policy "public visitors can read task checklist items"
on public.task_checklist_items for select to anon using (true);
create policy "public visitors can read activity schedules"
on public.activity_schedule_items for select to anon using (true);
create policy "public visitors can read equipment"
on public.equipment for select to anon using (true);
create policy "public visitors can read document links"
on public.document_links for select to anon using (true);
create policy "public visitors can read announcements"
on public.announcements for select to anon using (true);

revoke all on public.profiles, public.members, public.assignments from anon;

-- Experiences do not expose author_id to public readers.
revoke select on public.experiences from anon;
grant select (id, activity_id, task_id, kind, content) on public.experiences to anon;
create policy "public visitors can read experience notes"
on public.experiences for select to anon using (true);

-- updated_by is an internal user identifier and is omitted from public access.
revoke select on public.handover_records from anon;
grant select (id, term_id, department_id, department, activity_id, welcome_message,
  welcome_visible, drive_url, is_published, published_at, created_at, updated_at)
on public.handover_records to anon;
create policy "public visitors can read published handovers"
on public.handover_records for select to anon using (is_published);

grant select on public.handover_entries to anon;
create policy "public visitors can read published handover entries"
on public.handover_entries for select to anon
using (exists (
  select 1 from public.handover_records record
  where record.id = handover_entries.record_id
    and record.is_published
));
