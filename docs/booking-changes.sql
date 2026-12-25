-- Run in the Supabase SQL editor. Safe to run again.
-- Changed offers: an admin can save new terms directly, or ask the artist to approve them. While
-- a change waits, the booking stays confirmed and the old terms stand.

alter table public.casting_applications
  add column if not exists pending_terms jsonb,
  add column if not exists terms_log jsonb not null default '[]'::jsonb;

-- A change can only wait on a confirmed booking: cancelling one drops it.
create or replace function public.clear_pending_terms() returns trigger
language plpgsql as $$
begin
  if new.booking_status is distinct from 'confirmed' then
    new.pending_terms := null;
  end if;
  return new;
end $$;

drop trigger if exists clear_pending_terms on public.casting_applications;
create trigger clear_pending_terms before update on public.casting_applications
  for each row execute function public.clear_pending_terms();

-- Writes agreed terms to the application, the lineup row and the acts. Only the keys present in
-- p_terms change: fee, needs_travel, travel, needs_accommodation, act_ids. Internal use only.
create or replace function public.apply_booking_terms(p_application_id uuid, p_terms jsonb)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_app public.casting_applications;
  v_act record;
  v_ids uuid[];
  v_new_id uuid;
  v_order int;
begin
  select * into v_app from casting_applications where id = p_application_id for update;
  if v_app.booking_status is distinct from 'confirmed' or v_app.performer_id is null then
    raise exception 'Ansökan är inte bekräftad.';
  end if;

  if p_terms ? 'act_ids' then
    select coalesce(array_agg(x::uuid), '{}') into v_ids
      from jsonb_array_elements_text(p_terms -> 'act_ids') x;
    if not exists (select 1 from casting_application_acts
                   where application_id = p_application_id and id = any (v_ids)) then
      raise exception 'Minst en akt måste vara vald.';
    end if;

    for v_act in select id, performer_act_id from casting_application_acts
                 where application_id = p_application_id and not (id = any (v_ids))
    loop
      update casting_application_acts set is_selected = false, performer_act_id = null
        where id = v_act.id;
      delete from performer_acts where id = v_act.performer_act_id and event_id = v_app.event_id;
    end loop;

    for v_act in select * from casting_application_acts
                 where application_id = p_application_id and id = any (v_ids)
                 order by created_at
    loop
      update casting_application_acts set is_selected = true where id = v_act.id;
      if v_act.performer_act_id is null then
        select coalesce(max(display_order), 0) + 1 into v_order
          from performer_acts where event_id = v_app.event_id;
        insert into performer_acts (performer_id, event_id, act_name, description_sv,
                                    description_eng, video_url, display_order)
        values (v_app.performer_id, v_app.event_id, v_act.act_title,
                case when v_app.language = 'eng' then null else v_act.act_description end,
                case when v_app.language = 'eng' then v_act.act_description end,
                v_act.video_url, v_order)
        returning id into v_new_id;
        update casting_application_acts set performer_act_id = v_new_id where id = v_act.id;
      end if;
    end loop;
  end if;

  update casting_applications set
    proposed_fee = coalesce((p_terms ->> 'fee')::numeric, proposed_fee),
    needs_travel_costs = coalesce((p_terms ->> 'needs_travel')::boolean, needs_travel_costs),
    travel_cost_amount = coalesce((p_terms ->> 'travel')::numeric, travel_cost_amount),
    needs_accommodation = coalesce((p_terms ->> 'needs_accommodation')::boolean, needs_accommodation)
  where id = p_application_id
  returning * into v_app;

  update event_performers set
    final_fee = case when p_terms ? 'fee' then v_app.proposed_fee else final_fee end,
    travel_covered = case
      when p_terms ?| array['travel', 'needs_travel']
        then case when v_app.needs_travel_costs then coalesce(v_app.travel_cost_amount, 0) else 0 end
      else travel_covered
    end
  where event_id = v_app.event_id and performer_id = v_app.performer_id;
end $$;

-- What the board can do: 'request' (ask the artist), 'save' (no approval needed), 'agree' (they
-- said yes elsewhere), 'withdraw', and 'confirm' (book them without waiting for the link).
create or replace function public.booking_terms_admin(
  p_application_id uuid, p_action text, p_terms jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_app public.casting_applications;
  v_pending jsonb;
  v_logged jsonb := p_terms;
begin
  if not public.is_admin() then
    raise exception 'Endast admin.';
  end if;
  select * into v_app from casting_applications where id = p_application_id for update;
  if not found then
    raise exception 'Ansökan hittades inte.';
  end if;

  if p_action = 'confirm' then
    if v_app.review_status is distinct from 'yes' or v_app.booking_status = 'cancelled' then
      raise exception 'Ansökan kan inte bekräftas.';
    end if;
    perform confirm_and_migrate_artist(p_application_id, v_app.access_token,
      (p_terms ->> 'fee')::numeric, (p_terms ->> 'travel')::numeric);
  elsif v_app.booking_status is distinct from 'confirmed' then
    raise exception 'Ansökan är inte bekräftad.';
  elsif p_action = 'request' then
    update casting_applications
      set pending_terms = coalesce(pending_terms, '{}'::jsonb) || p_terms
        || jsonb_build_object('requested_at', now())
      where id = p_application_id;
  elsif p_action = 'save' then
    perform apply_booking_terms(p_application_id, p_terms);
    -- What was just saved no longer waits for an answer.
    v_pending := v_app.pending_terms - array(select jsonb_object_keys(p_terms));
    if v_pending - 'requested_at' = '{}'::jsonb then
      v_pending := null;
    end if;
    update casting_applications set pending_terms = v_pending where id = p_application_id;
  elsif p_action = 'agree' then
    if v_app.pending_terms is null then
      raise exception 'Ingen ändring väntar.';
    end if;
    v_logged := v_app.pending_terms;
    perform apply_booking_terms(p_application_id, v_app.pending_terms);
    update casting_applications set pending_terms = null where id = p_application_id;
  elsif p_action = 'withdraw' then
    v_logged := v_app.pending_terms;
    update casting_applications set pending_terms = null where id = p_application_id;
  else
    raise exception 'Okänd åtgärd.';
  end if;

  update casting_applications
    set terms_log = terms_log || jsonb_build_object('action', p_action, 'at', now(),
      'by', auth.jwt() ->> 'email', 'terms', v_logged)
    where id = p_application_id;
end $$;

-- The artist accepts the waiting change from their booking link. p_requested_at makes sure they
-- accept the version they actually saw.
create or replace function public.accept_booking_change(
  p_application_id uuid, p_token uuid, p_requested_at text
) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_app public.casting_applications;
begin
  select * into v_app from casting_applications
    where id = p_application_id and access_token = p_token for update;
  if not found then
    raise exception 'Ogiltig eller saknad åtkomsttoken.';
  end if;
  if v_app.pending_terms is null or v_app.pending_terms ->> 'requested_at' <> p_requested_at then
    raise exception 'Ändringen har uppdaterats. Ladda om sidan.';
  end if;

  perform apply_booking_terms(p_application_id, v_app.pending_terms);
  update casting_applications
    set pending_terms = null,
        terms_log = terms_log || jsonb_build_object('action', 'accept', 'at', now(),
          'by', 'artist', 'terms', v_app.pending_terms)
    where id = p_application_id;
end $$;

revoke execute on function public.apply_booking_terms(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.booking_terms_admin(uuid, text, jsonb) from public, anon;
grant execute on function public.booking_terms_admin(uuid, text, jsonb) to authenticated;
grant execute on function public.accept_booking_change(uuid, uuid, text) to anon, authenticated;

-- Same as before, except the artist no longer receives the board's private notes (or the log).
create or replace function public.get_casting_application_by_token(p_id uuid, p_token uuid)
returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_result jsonb;
begin
  if p_token is null then
    raise exception 'Access token saknas.';
  end if;

  select (to_jsonb(ca) - 'admin_notes' - 'terms_log') || jsonb_build_object(
    'events', (
      select to_jsonb(e) from (
        select id, title, event_start from events where id = ca.event_id
      ) e
    ),
    'performers', (
      select to_jsonb(p) from (
        select id, bio_sv, bio_eng from performers where id = ca.performer_id
      ) p
    ),
    'event_performers', (
      select to_jsonb(ep) from (
        select dietary_requirements, dietary_category, travel_receipts, plus_one_name,
               plus_one_email, plus_one_needs_accommodation, travel_covered, travels_by_car,
               artist_note
        from event_performers
        where event_id = ca.event_id and performer_id = ca.performer_id
      ) ep
    ),
    'acts', (
      select jsonb_agg(
        to_jsonb(caa) || jsonb_build_object(
          'performer_acts', (
            select to_jsonb(pa) from (
              select id, act_name, description_sv, description_eng, audio_files,
                     stage_preparations, pick_up_cleaning, act_notes
              from performer_acts where id = caa.performer_act_id
            ) pa
          )
        )
        order by caa.created_at
      )
      from casting_application_acts caa
      where caa.application_id = ca.id
    )
  )
  into v_result
  from casting_applications ca
  where ca.id = p_id and ca.access_token = p_token;

  if v_result is null then
    raise exception 'Ansökan hittades inte, eller så är token ogiltig.';
  end if;

  return v_result;
end;
$function$;

-- Fix: a new application with a single act was never marked as selected (there is no checkbox
-- for one act), so confirming it failed with "Ingen akt är vald".
create or replace function public.submit_casting_application(p_application jsonb, p_acts jsonb)
returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_application_id uuid;
  v_act jsonb;
begin
  if jsonb_array_length(p_acts) < 1 then
    raise exception 'Minst en akt krävs för att skicka in en ansökan.';
  end if;

  insert into casting_applications (
    event_id, performer_name, email, phone, city, country, promo_image_id, promo_text,
    photographer, language, instagram_link, other_link, agreed_to_terms,
    requested_fee, proposed_fee, needs_travel_costs, needs_accommodation,
    accommodation_notes, slug
  )
  values (
    (p_application->>'event_id')::uuid,
    p_application->>'performer_name',
    p_application->>'email',
    p_application->>'phone',
    p_application->>'city',
    p_application->>'country',
    p_application->>'promo_image_id',
    p_application->>'promo_text',
    p_application->>'photographer',
    coalesce((p_application->>'language')::language, 'sv'),
    p_application->>'instagram_link',
    p_application->>'other_link',
    coalesce((p_application->>'agreed_to_terms')::boolean, true),
    (p_application->>'requested_fee')::numeric,
    (p_application->>'requested_fee')::numeric,
    coalesce((p_application->>'needs_travel_costs')::boolean, false),
    coalesce((p_application->>'needs_accommodation')::boolean, false),
    p_application->>'accommodation_notes',
    p_application->>'slug'
  )
  returning id into v_application_id;

  for v_act in select * from jsonb_array_elements(p_acts)
  loop
    insert into casting_application_acts
      (application_id, act_title, act_description, video_url, is_selected)
    values (
      v_application_id,
      v_act->>'act_title',
      v_act->>'act_description',
      v_act->>'video_url',
      jsonb_array_length(p_acts) = 1
    );
  end loop;

  return v_application_id;
end;
$function$;

update public.casting_application_acts x set is_selected = true
 where not x.is_selected
   and exists (select 1 from public.casting_applications a
                where a.id = x.application_id and a.review_status in ('pending', 'yes', 'maybe')
                  and a.booking_status is distinct from 'cancelled')
   and (select count(*) from public.casting_application_acts y
         where y.application_id = x.application_id) = 1;
