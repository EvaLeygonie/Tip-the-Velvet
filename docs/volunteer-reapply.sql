-- Join Us form: a returning applicant (same name and email) updates their existing contact
-- instead of creating a duplicate or being refused, and the "interested" tick is added to the
-- event. Star, board note, fee, "worked with us" and history are left alone, and an empty field
-- never wipes a saved one. Returns nothing, so the form can't be used to check who is listed.
create or replace function public.submit_join_application(
  p_name text,
  p_email text,
  p_phone text,
  p_role public.staff_volunteer_type,
  p_role_details text,
  p_link text,
  p_language public.language,
  p_event_id uuid default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if p_role = 'board' or coalesce(trim(p_name), '') = '' or coalesce(trim(p_email), '') = '' then
    raise exception 'invalid application';
  end if;

  select id into v_id
  from staff_volunteers
  where lower(trim(email)) = lower(trim(p_email))
    and lower(trim(name)) = lower(trim(p_name))
  order by (role = p_role) desc, created_at desc
  limit 1;

  if v_id is null then
    insert into staff_volunteers
      (name, email, phone, role, role_details, link, language, agreed_to_terms)
    values
      (trim(p_name), trim(p_email), p_phone, p_role, p_role_details, p_link, p_language, true)
    returning id into v_id;
  else
    update staff_volunteers
    -- Phone and description follow the new application. A saved role or link is never
    -- replaced, since anyone who knows a name and email could send the form; a different role
    -- is noted in the description for the board to change by hand.
    set phone = coalesce(nullif(p_phone, ''), phone),
        role_details = case
          when role = p_role
            or strpos(coalesce(nullif(p_role_details, ''), role_details, ''), '(Also applied as: ') > 0
            then coalesce(nullif(p_role_details, ''), role_details)
          else concat_ws(' ', coalesce(nullif(p_role_details, ''), role_details),
                         '(Also applied as: ' || replace(p_role::text, '_', ' ') || ')')
        end,
        link = coalesce(nullif(link, ''), nullif(p_link, '')),
        language = p_language,
        agreed_to_terms = true
    where id = v_id;
  end if;

  if p_event_id is not null and exists (
    select 1 from events
    where id = p_event_id and status = 'published' and staff_recruitment_open
  ) then
    insert into event_staff_invitations (event_id, staff_id, status)
    values (p_event_id, v_id, 'interested')
    on conflict (event_id, staff_id) do update
      set status = 'interested'
      where event_staff_invitations.status <> 'confirmed';
  end if;
end;
$function$;

revoke all on function public.submit_join_application(
  text, text, text, public.staff_volunteer_type, text, text, public.language, uuid
) from public;
grant execute on function public.submit_join_application(
  text, text, text, public.staff_volunteer_type, text, text, public.language, uuid
) to anon, authenticated;
