-- Security fixes, part 1. Safe to run straight away.
-- Run the whole file in the Supabase SQL Editor. It either all works or nothing changes.

begin;

-- A. The public views must be read-only. Until now anyone could edit or delete through them.
revoke insert, update, delete, truncate on public.public_performers from anon, authenticated;
revoke insert, update, delete, truncate on public.public_photographers from anon, authenticated;
revoke insert, update, delete, truncate on public.public_event_entertainers from anon, authenticated;

-- B. Approved list of admins. An account that isn't on the list can't see or change anything.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
-- No policies on purpose: the list can only be changed here in the SQL Editor.
alter table public.admin_users enable row level security;

insert into public.admin_users (user_id)
select id from auth.users
where email in (
  'eva.leygonie@gmail.com',
  'andrea.lucia.jensen@gmail.com',
  'pontus.lioh@gmail.com',
  'lillqrill@gmail.com'
)
on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as 'select exists (select 1 from public.admin_users where user_id = auth.uid())';

drop policy if exists "Only listed admins" on public.casting_application_acts;
create policy "Only listed admins" on public.casting_application_acts as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.casting_applications;
create policy "Only listed admins" on public.casting_applications as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.clubs;
create policy "Only listed admins" on public.clubs as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.door_shift_slots;
create policy "Only listed admins" on public.door_shift_slots as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_feedback;
create policy "Only listed admins" on public.event_feedback as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_images;
create policy "Only listed admins" on public.event_images as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_info_items;
create policy "Only listed admins" on public.event_info_items as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_info_links;
create policy "Only listed admins" on public.event_info_links as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_payable_files;
create policy "Only listed admins" on public.event_payable_files as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_payables;
create policy "Only listed admins" on public.event_payables as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_performers;
create policy "Only listed admins" on public.event_performers as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_print_items;
create policy "Only listed admins" on public.event_print_items as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_sponsors;
create policy "Only listed admins" on public.event_sponsors as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_staff_food;
create policy "Only listed admins" on public.event_staff_food as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_staff_invitations;
create policy "Only listed admins" on public.event_staff_invitations as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.event_staff_volunteers;
create policy "Only listed admins" on public.event_staff_volunteers as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.events;
create policy "Only listed admins" on public.events as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.feedback_custom_aspects;
create policy "Only listed admins" on public.feedback_custom_aspects as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.info_reminders;
create policy "Only listed admins" on public.info_reminders as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.info_template_items;
create policy "Only listed admins" on public.info_template_items as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.marketing_posts;
create policy "Only listed admins" on public.marketing_posts as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.old_event_images;
create policy "Only listed admins" on public.old_event_images as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.old_events;
create policy "Only listed admins" on public.old_events as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.performer_acts;
create policy "Only listed admins" on public.performer_acts as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.performers;
create policy "Only listed admins" on public.performers as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.print_standard_items;
create policy "Only listed admins" on public.print_standard_items as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.site_settings;
create policy "Only listed admins" on public.site_settings as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.sponsors;
create policy "Only listed admins" on public.sponsors as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.staff_volunteers;
create policy "Only listed admins" on public.staff_volunteers as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.todos;
create policy "Only listed admins" on public.todos as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.venues;
create policy "Only listed admins" on public.venues as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.vip_checkins;
create policy "Only listed admins" on public.vip_checkins as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on public.vip_manual_entries;
create policy "Only listed admins" on public.vip_manual_entries as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Only listed admins" on storage.objects;
create policy "Only listed admins" on storage.objects as restrictive for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Cancelling a booking now follows the same rules as the tables above.
alter function public.cancel_confirmed_booking(uuid, public.casting_review_status) security invoker;

commit;

-- TO ADD A NEW ADMIN LATER: create the user under Authentication, then run
--   insert into public.admin_users (user_id)
--   select id from auth.users where email = 'new.person@example.com';
--
-- A NEW TABLE added later needs its own "Only listed admins" policy, like the ones above.
