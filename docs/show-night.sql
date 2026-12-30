-- Run in the Supabase SQL editor. Safe to run again.
-- Show-night fixes and event reminders: volunteer dress code, entrance info, emailed to-dos.

-- Which reminder to-dos have already been emailed, so none goes out twice.
alter table public.todos
  add column if not exists reminded_at timestamptz;

-- Events that already have an info page get the two new text sections (new events get them
-- from the built-in template).
insert into public.event_info_items
  (event_id, kind, audiences, sort_order, title_sv, title_eng, body_sv, body_eng, template_key)
select e.id, 'text', array['volunteer'],
  coalesce((select max(sort_order) from public.event_info_items x where x.event_id = e.id), 0) + v.n,
  v.title_sv, v.title_eng, v.body_sv, v.body_eng, v.key
from public.events e
cross join (values
  (1, 'text:volunteer-dress-code', 'Klädkod för volontärer', 'Volunteer dress code',
   E'Klädkoden gäller även dig som volontär – inga jeans och t-shirt. Inspiration finns på tipthevelvet.nu/dresscode.',
   E'The dress code applies to volunteers too – no jeans and T-shirt. See tipthevelvet.nu/dresscode for ideas.'),
  (2, 'text:entrance-lift-accessibility-security', 'Entré: hiss, tillgänglighet och säkerhet',
   'Entrance: lift, accessibility and security',
   E'Hiss: [var den finns och hur man får använda den]\nTillgänglighet: [trappor, rullstolsväg, toalett]\nSäkerhet: [nödutgångar, första hjälpen, vem man ringer]',
   E'Lift: [where it is and how to use it]\nAccessibility: [stairs, wheelchair route, toilet]\nSecurity: [emergency exits, first aid, who to call]')
) as v(n, key, title_sv, title_eng, body_sv, body_eng)
where e.event_start > now()
  and exists (select 1 from public.event_info_items x where x.event_id = e.id)
  and not exists (
    select 1 from public.event_info_items x where x.event_id = e.id and x.template_key = v.key
  );

insert into public.print_standard_items (label, professional, copies, sort_order)
select 'Entréinfo (hiss, tillgänglighet, säkerhet)', false, 2,
  coalesce((select max(sort_order) from public.print_standard_items), 0) + 1
where not exists (select 1 from public.print_standard_items where label like 'Entréinfo%');
