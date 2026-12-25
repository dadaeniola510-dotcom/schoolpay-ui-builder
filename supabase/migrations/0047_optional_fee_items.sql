-- Optional fee items (e.g. school uniform): compulsory items bill every term,
-- optional ones only when the parent chooses them.
alter table public.fee_structures add column if not exists optional boolean not null default false;

create table if not exists public.fee_selections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  pupil_id uuid not null references public.pupils(id) on delete cascade,
  fee_structure_id uuid not null references public.fee_structures(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (pupil_id, fee_structure_id)
);
alter table public.fee_selections enable row level security;
create policy fee_selections_parent_read on public.fee_selections for select
  using (exists (select 1 from public.pupils p where p.id = fee_selections.pupil_id and p.parent_id = auth.uid()));
create policy fee_selections_staff_read on public.fee_selections for select
  using (exists (select 1 from public.user_roles ur where ur.user_id = auth.uid()
    and ur.school_id = fee_selections.school_id and ur.role in ('owner','principal','finance')));
