-- Run in the Supabase SQL editor BEFORE deploying the /admin/costume page. Safe to run again.
-- Contestants and jury categories for the costume competition (see costume-competition.md), and
-- the two print sheets on every event's "To print" list. Public voting comes in a later file.

create table if not exists public.costume_categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  -- how many winners the category has
  slots integer not null default 1 check (slots between 1 and 5),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  -- stops two devices from adding the standard categories twice
  unique (event_id, name)
);

create table if not exists public.costume_contestants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  -- the number on the sign-up sheet
  number integer not null check (number between 1 and 99),
  -- first name or nickname
  name text not null default '',
  -- what they made themselves
  comment text,
  -- Cloudinary id of the registration photo. Temporary: deleted after the show.
  photo_public_id text,
  jury_status text not null default 'undecided'
    check (jury_status in ('undecided', 'yes', 'maybe', 'no')),
  jury_category_id uuid references public.costume_categories(id) on delete set null,
  -- honorable mention candidates: 1 = first choice, 2 = first reserve, ...
  mention_rank integer,
  created_at timestamptz not null default now(),
  unique (event_id, number)
);

alter table public.costume_categories enable row level security;
alter table public.costume_contestants enable row level security;

drop policy if exists "Admins full access costume_categories" on public.costume_categories;
create policy "Admins full access costume_categories" on public.costume_categories
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "Admins full access costume_contestants" on public.costume_contestants;
create policy "Admins full access costume_contestants" on public.costume_contestants
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

insert into public.print_standard_items (label, copies, professional, sort_order)
select v.label, v.copies, false, v.sort_order
from (values
  ('Anmälningslista dräkttävling', 2, 12),
  ('Resultatblad dräkttävling', 1, 13)
) as v(label, copies, sort_order)
where not exists (select 1 from public.print_standard_items p where p.label = v.label);
