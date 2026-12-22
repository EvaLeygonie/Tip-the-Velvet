-- "Great to work with" star and a private board note on staff/volunteer contacts.
-- Readable by listed admins only (existing RLS on staff_volunteers).
alter table public.staff_volunteers
  add column if not exists is_favourite boolean not null default false,
  add column if not exists board_note text;
