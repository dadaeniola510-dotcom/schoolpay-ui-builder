-- Public school website content (About, contact and programme text).
alter table public.school_homepage_settings
  add column if not exists email text,
  add column if not exists working_hours text,
  add column if not exists about text,
  add column if not exists vision text,
  add column if not exists mission text,
  add column if not exists core_values text,
  add column if not exists curriculum text;
