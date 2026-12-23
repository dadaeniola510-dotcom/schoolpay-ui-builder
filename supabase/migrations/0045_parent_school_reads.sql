-- Parents have a user_roles row with no school_id, so the school-wide read
-- policies never matched them: the parent "School life" tabs (house,
-- calendar, homework) and class names came back empty. Give parents read
-- access to their own child's school data, through pupils.parent_id.

create policy houses_parent_read on public.houses for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = houses.school_id));

create policy classes_parent_read on public.classes for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = classes.school_id));

create policy calendar_events_parent_read on public.calendar_events for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = calendar_events.school_id));

create policy subjects_parent_read on public.subjects for select
  using (exists (select 1 from public.pupils p where p.parent_id = auth.uid() and p.school_id = subjects.school_id));

create policy homework_parent_read on public.homework for select
  using (
    published = true
    and exists (
      select 1 from public.pupils p
      where p.parent_id = auth.uid()
        and p.school_id = homework.school_id
        and (homework.class_id is null or homework.class_id = p.class_id)
    )
  );
