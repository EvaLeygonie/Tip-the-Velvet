import { supabase } from '@/lib/supabase'
import type {
  Event,
  OldEvent,
  CreateEventInput,
  CreateEventImageInput,
  Performer,
  EventPerformer,
  StaffVolunteers,
  Sponsors,
  PerformerAct,
  DietaryCategory,
  VolunteerShift,
} from '@/types/types'
import { deleteFromCloudinary } from './cloudinaryService'
import { updateRow, deleteRow } from './databaseService'
import { extractInstagramHandle } from '@/lib/utils'
import {
  STANDING_ORGANIZERS,
  SHOW_CONSTANT_SEGMENTS,
} from '@/components/admin/event-plan/constants'

export interface EventPerformerRow {
  display_order: number
  is_revealed: boolean
  performer: Performer
}

//=== READ ===///

export async function fetchEvents(isOldEvent: false): Promise<Event[]>
export async function fetchEvents(isOldEvent: true): Promise<OldEvent[]>
export async function fetchEvents(isOldEvent: boolean): Promise<Event[] | OldEvent[]> {
  const table = isOldEvent ? 'old_events' : 'events'
  const orderColumn = isOldEvent ? 'date' : 'event_start'
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .order(orderColumn, { ascending: false })
  if (error) throw error
  return (data || []) as Event[] | OldEvent[]
}

export async function fetchEventsForAdmin(): Promise<Event[]> {
  const { data, error } = await supabase
    .from('events')
    .select(
      'id, title, slug, status, event_start, venue_id, image_id, description_sv, description_eng, has_casting_call'
    )
    .order('event_start', { ascending: false })

  if (error) throw error
  return (data || []) as Event[]
}

// Used by the public Join Us form to decide what to show about volunteer recruitment —
// returns the event regardless of staff_recruitment_open so the form can distinguish
// "open" from "closed but still worth mentioning" rather than seeing nothing either way.
export const getNearestUpcomingEvent = async (): Promise<Pick<
  Event,
  'id' | 'title' | 'event_start' | 'staff_recruitment_open'
> | null> => {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, event_start, staff_recruitment_open')
    .eq('status', 'published')
    .gte('event_start', new Date().toISOString())
    .order('event_start', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data
}

export const getEventWithImages = async (slug: string, isOldEvent: boolean) => {
  if (isOldEvent) {
    const { data, error } = await supabase
      .from('old_events')
      .select('*, old_event_images(*)')
      .eq('slug', slug)
      .single()

    if (error) throw error

    return {
      ...data,
      images: data.old_event_images || [],
    }
  } else {
    const { data, error } = await supabase
      .from('events')
      .select(
        `
        *,
        event_images(*),
        venues:venue_id (id, name, map_link),
        public_photographers:photographer_id (id, name, link)
      `
      )
      .eq('slug', slug)
      .single()

    if (error) throw error

    return {
      ...data,
      images: data.event_images || [],
    }
  }
}

export const getEventPerformers = async (eventId: string): Promise<EventPerformerRow[]> => {
  const { data, error } = await supabase
    .from('event_performers')
    .select(
      `
      display_order,
      is_revealed,
      performer:public_performers (
        id,
        performer_name,
        promo_image_id,
        slug
      )
    `
    )
    .eq('event_id', eventId)
    .order('display_order', { ascending: true })

  if (error) throw error

  return (data || []) as unknown as EventPerformerRow[]
}

export interface EventMarketingData {
  id: string
  title: string
  subtitle: string | null
  slug: string
  imageId: string | null
  descriptionSv: string | null
  descriptionEng: string | null
  ticketUrl: string | null
  hashtags: string | null
  location: string | null
  eventStart: string | null
  revealDate: string | null
  castingCallDeadline: string | null
  castingCallStart: string | null
  // The theme text from the event editor, used by the casting call emails
  castingInfoSv: string | null
  castingInfoEng: string | null
  ticketReleaseDate: string | null
  pinterestLink: string | null
  fbAlbumUrl: string | null
  // Link to the full photobooth set (every guest gets ~5 shots, too many for the Facebook album).
  photoboothUrl: string | null
  // The event's own assigned photographer (events.photographer_id) — used by
  // PhotoCornerCard.tsx to credit whoever's actually shooting this event instead of a
  // hardcoded default. null when no photographer is assigned yet.
  photographer: { name: string; instagramHandle: string | null } | null
}

// The event-level half of the Marketing tab (AdminMarketing.tsx) — the templated posts'
// content/image, plus event_start (for computing every post's suggested date) and each
// fixed post type's own relevant date, in one light read.
export const getEventMarketingData = async (
  eventId: string
): Promise<EventMarketingData | null> => {
  const { data, error } = await supabase
    .from('events')
    .select(
      'id, title, subtitle, slug, image_id, description_sv, description_eng, ticket_url, hashtags, location, event_start, reveal_date, casting_call_deadline, casting_call_start, casting_info_sv, casting_info_eng, ticket_release_date, pinterest_link, fb_album_url, photobooth_url, photographer:public_photographers!events_photographer_id_fkey(name, link)'
    )
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  const photographer = data.photographer as { name: string | null; link: string | null } | null

  return {
    id: data.id,
    title: data.title,
    subtitle: data.subtitle,
    slug: data.slug,
    imageId: data.image_id,
    descriptionSv: data.description_sv,
    descriptionEng: data.description_eng,
    ticketUrl: data.ticket_url,
    hashtags: data.hashtags,
    location: data.location,
    eventStart: data.event_start,
    revealDate: data.reveal_date,
    pinterestLink: data.pinterest_link,
    fbAlbumUrl: data.fb_album_url,
    photoboothUrl: data.photobooth_url,
    castingCallDeadline: data.casting_call_deadline,
    castingCallStart: data.casting_call_start,
    castingInfoSv: data.casting_info_sv,
    castingInfoEng: data.casting_info_eng,
    ticketReleaseDate: data.ticket_release_date,
    photographer: photographer?.name
      ? { name: photographer.name, instagramHandle: extractInstagramHandle(photographer.link) }
      : null,
  }
}

export interface AdminEventPerformerRow extends EventPerformer {
  performer: Performer
  // The promo image submitted with THIS event's casting application, not
  // performer.promo_image_id — a returning performer's profile picture is left untouched
  // at confirm time, so it can be a completely different (often older) image than what
  // they submitted for this specific event/act. Falls back to the profile picture only if
  // no matching application row exists (e.g. a performer added by hand).
  eventPromoImageId: string | null
  // Same reasoning as eventPromoImageId — the photo credit for THAT image, not
  // performer.photographer (a different, possibly stale credit tied to their profile pic).
  eventPhotographer: string | null
  // From this event's casting application — whether the artist asked for travel costs/
  // accommodation to be covered at all, plus the travel estimate negotiated before
  // confirmation (the Travel & boende tab's "preliminary" price, shown when the row's own
  // final travel_covered is still unset). The board-facing "actual" fields (travel_covered,
  // accommodation, notes, travel_receipts) already come through via the `...row` spread
  // above — these two are the only pieces that tab needs from the original application.
  // Direct feedback 2026-09-22.
  needsTravelCosts: boolean
  preliminaryTravelCost: number | null
  needsAccommodation: boolean
  // The artist's own stated accommodation needs (pet allergies, has a car, etc.) — read-only
  // context in that tab, distinct from event_performers.accommodation (the board's own "where
  // we're actually putting them" plan, editable there).
  artistAccommodationNotes: string | null
  // Lets the Travel & boende tab link an artist's name straight to their own booking portal
  // (/casting/confirm/:id?token=...) — the same page ArtistBookingPortal/BookedArtistForm
  // shows the artist, so the board can see every logistics detail in one place instead of
  // this tab re-displaying all of it. null when no matching application exists (e.g. a
  // performer added by hand). Direct feedback 2026-09-22.
  castingApplicationId: string | null
  castingApplicationToken: string | null
}

export interface AdminEventPlanData {
  performers: AdminEventPerformerRow[]
  ticketUrl: string | null
  hashtags: string | null
}

export const getEventPerformersForAdmin = async (eventId: string): Promise<AdminEventPlanData> => {
  const [lineup, applications, eventRow] = await Promise.all([
    supabase
      .from('event_performers')
      .select('*, performer:performers(*)')
      .eq('event_id', eventId)
      .order('display_order', { ascending: true }),
    supabase
      .from('casting_applications')
      .select(
        'id, access_token, performer_id, promo_image_id, photographer, needs_travel_costs, travel_cost_amount, needs_accommodation, accommodation_notes'
      )
      .eq('event_id', eventId)
      .not('performer_id', 'is', null),
    supabase.from('events').select('ticket_url, hashtags').eq('id', eventId).maybeSingle(),
  ])

  if (lineup.error) throw lineup.error
  if (applications.error) throw applications.error
  if (eventRow.error) throw eventRow.error

  const appByPerformerId = new Map(
    (applications.data || []).map((a) => [a.performer_id as string, a])
  )

  const performers = ((lineup.data || []) as unknown as AdminEventPerformerRow[]).map((row) => {
    const app = appByPerformerId.get(row.performer_id)
    return {
      ...row,
      eventPromoImageId: app?.promo_image_id ?? row.performer?.promo_image_id ?? null,
      eventPhotographer: app?.photographer ?? null,
      needsTravelCosts: app?.needs_travel_costs ?? false,
      preliminaryTravelCost: app?.travel_cost_amount ?? null,
      needsAccommodation: app?.needs_accommodation ?? false,
      artistAccommodationNotes: app?.accommodation_notes ?? null,
      castingApplicationId: app?.id ?? null,
      castingApplicationToken: app?.access_token ?? null,
    }
  })

  return {
    performers,
    ticketUrl: eventRow.data?.ticket_url ?? null,
    hashtags: eventRow.data?.hashtags ?? null,
  }
}

export interface AdminEventStaffRow {
  id: string
  role: StaffVolunteers['role']
  role_details: string | null
  needs_food: boolean
  dietary_category: DietaryCategory | null
  dietary_notes: string | null
  // Only meaningful for role: 'volunteer' — every other role leaves both null/false.
  shift: VolunteerShift | null
  in_charge: boolean
  // Null until the board sets one for this specific event — UI falls back to
  // staff.fee (the person's usual rate) for display, but a save here only ever writes this
  // column, never the profile's own fee. Never meaningful for role: 'volunteer' (unpaid by
  // definition), same as shift above. Direct feedback 2026-10-07 (the Arzon case — one
  // person, paid as entertainment but not for the volunteer shift he's also covering).
  fee: number | null
  // Pre-show entertainers (role 'entertainment') only — their public profile and reveal
  // state, see entertainerService.ts. Null/false for every other role.
  display_name: string | null
  title_sv: string | null
  title_eng: string | null
  bio_sv: string | null
  bio_eng: string | null
  image_id: string | null
  instagram_link: string | null
  other_link: string | null
  is_revealed: boolean
  staff: StaffVolunteers
}

// Confirmed staff/volunteers for one event, joined with their roster contact info — the
// Event Planning tab's operational view (who's actually confirmed for *this* show), as
// opposed to Contacts' global roster. Assigning someone new still happens on Contacts;
// this is read/edit-details/remove only.
export const getEventStaffForAdmin = async (eventId: string): Promise<AdminEventStaffRow[]> => {
  const { data, error } = await supabase
    .from('event_staff_volunteers')
    .select(
      'id, role, role_details, needs_food, dietary_category, dietary_notes, shift, in_charge, fee, display_name, title_sv, title_eng, bio_sv, bio_eng, image_id, instagram_link, other_link, is_revealed, staff:staff_volunteers(*)'
    )
    .eq('event_id', eventId)

  if (error) throw error
  return (data || []) as unknown as AdminEventStaffRow[]
}

export interface AdminEventOrganizerFoodRow {
  staff_id: string
  needs_food: boolean
  dietary_category: DietaryCategory | null
  dietary_notes: string | null
  staff: StaffVolunteers
}

// The 4 standing organizers' food/dietary for one event — a separate table from
// event_staff_volunteers (event_staff_food, keyed on event_id+staff_id with no role at
// all) since organizers don't hold an event-specific staffing role the way everyone else
// on the Food tab does; they're just always there. Rows are seeded automatically by
// createEvent below and by the one-off backfill for events that already existed, so this
// should normally never come back empty for an event created after 2026-09-21.
//
// Explicitly scoped to STANDING_ORGANIZERS' staff_ids rather than "every row in
// event_staff_food for this event" — turns out that table already held 14 leftover rows
// for Pandaemonium's real staff/volunteers (a stale mirror of their event_staff_volunteers
// dietary data from an earlier, abandoned migration attempt, discovered 2026-09-21 while
// chasing a food-count bug). Without this filter, those rows got counted as if they were
// organizers, inflating "X people need food" well past reality.
export const getEventOrganizerFood = async (
  eventId: string
): Promise<AdminEventOrganizerFoodRow[]> => {
  const { data: organizerStaff, error: organizerError } = await supabase
    .from('staff_volunteers')
    .select('id')
    .in(
      'email',
      STANDING_ORGANIZERS.map((o) => o.email)
    )
  if (organizerError) throw organizerError
  const organizerIds = organizerStaff.map((sv) => sv.id)
  if (organizerIds.length === 0) return []

  const { data, error } = await supabase
    .from('event_staff_food')
    .select('staff_id, needs_food, dietary_category, dietary_notes, staff:staff_volunteers(*)')
    .eq('event_id', eventId)
    .in('staff_id', organizerIds)

  if (error) throw error
  return (data || []) as unknown as AdminEventOrganizerFoodRow[]
}

export interface AdminEventSponsorRow {
  sponsor_id: string
  role: Sponsors['sponsor_type']
  details: string | null
  has_merch_table: boolean
  // A sponsor showing/hanging their own work at the event (e.g. art on the walls) — same
  // "independent flag, not a role, one can be in several spots" pattern as has_merch_table.
  // Direct feedback 2026-09-22.
  has_exhibition: boolean
  // Whether this prize sponsor has actually handed over their competition prize yet — only
  // meaningful for role: 'prize', but stored on every row same as has_merch_table. Drives
  // the Dashboard's 2-state "Sponsorer" card: red/orange while slots are unfilled, then a
  // second orange state once all 4 are filled but not all have this set. 2026-09-22.
  has_gotten_price: boolean
  // Separate from `details` (which is the prize note) — a merch table's own practical
  // logistics note (space needed, etc.), independent of what prize a sponsor is providing.
  // Direct feedback 2026-09-22: the two were sharing one field, which didn't make sense for
  // a sponsor who's both a prize sponsor and running a table.
  merch_table_notes: string | null
  sponsor: Sponsors
}

// Confirmed sponsors for one event, joined with their roster contact info — same shape/
// reasoning as getEventStaffForAdmin above.
export const getEventSponsorsForAdmin = async (
  eventId: string
): Promise<AdminEventSponsorRow[]> => {
  const { data, error } = await supabase
    .from('event_sponsors')
    .select(
      'sponsor_id, role, details, has_merch_table, has_exhibition, has_gotten_price, merch_table_notes, sponsor:sponsors(*)'
    )
    .eq('event_id', eventId)

  if (error) throw error
  return (data || []) as unknown as AdminEventSponsorRow[]
}

export interface AdminEventActRow extends PerformerAct {
  // null for a manual/constant segment (performer_id is null on that row) — see
  // SHOW_CONSTANT_SEGMENTS and createManualShowSegment below.
  performer: Pick<Performer, 'id' | 'performer_name'> | null
}

// Show Planning's data source — performer_acts already collects everything a real running
// order needs (stage_preparations/pick_up_cleaning/act_notes, per the org's own "Set list"
// documents), it just never had an admin-facing view before. Also holds manual/constant
// segments now (performer_id: null) — see the 2026-09-21 Show Planning overhaul.
export const getEventActsForAdmin = async (eventId: string): Promise<AdminEventActRow[]> => {
  const { data, error } = await supabase
    .from('performer_acts')
    .select('*, performer:performers(id, performer_name)')
    .eq('event_id', eventId)
    .order('display_order', { ascending: true })

  if (error) throw error
  return (data || []) as unknown as AdminEventActRow[]
}

export const updatePerformerActOrder = (id: string, displayOrder: number) =>
  updateRow('performer_acts', id, { display_order: displayOrder })

export const updatePerformerActNotes = (
  id: string,
  patch: Partial<
    Pick<PerformerAct, 'stage_preparations' | 'pick_up_cleaning' | 'act_notes' | 'audio_files'>
  >
) => updateRow('performer_acts', id, patch)

// Manual/constant segments only — a real act's act_name is artist-submitted and stays
// read-only in the admin UI, unlike a manual segment's title which the board writes itself.
export const updateShowSegmentTitle = (id: string, actName: string) =>
  updateRow('performer_acts', id, { act_name: actName })

// One-off host bits, board appearances, etc. that aren't a submitted act — a performer_acts
// row with no performer. Added at the end of its set; the board repositions it via drag and
// drop afterward like any other segment.
export const createManualShowSegment = async (
  eventId: string,
  setNumber: 1 | 2
): Promise<AdminEventActRow> => {
  const { data: existing, error: existingError } = await supabase
    .from('performer_acts')
    .select('display_order')
    .eq('event_id', eventId)
    .order('display_order', { ascending: false })
    .limit(1)
  if (existingError) throw existingError
  const nextOrder = (existing?.[0]?.display_order ?? -1) + 1

  const { data, error } = await supabase
    .from('performer_acts')
    .insert([
      {
        event_id: eventId,
        performer_id: null,
        act_name: '',
        set_number: setNumber,
        display_order: nextOrder,
      },
    ])
    .select('*, performer:performers(id, performer_name)')
    .single()
  if (error) throw error
  return data as unknown as AdminEventActRow
}

export const deleteManualShowSegment = (id: string) => deleteRow('performer_acts', id)

// Persists a drag-and-drop result — the moved item's new set plus every row's recomputed
// display_order (kept as one global sequence spanning both sets, same as before this
// feature; set_number is purely a grouping tag layered on top of it). Same "no bulk RPC,
// just Promise.all the row updates" pattern as the rest of this file.
export const reorderShowProgram = async (
  rows: { id: string; display_order: number; set_number: number }[]
): Promise<void> => {
  await Promise.all(
    rows.map((r) =>
      updateRow('performer_acts', r.id, {
        display_order: r.display_order,
        set_number: r.set_number,
      })
    )
  )
}

// The show producer can lock a set's order once it is done: its rows can still be opened and
// edited, but not moved by accident. Stored on the event (docs/show-locks.sql), so it holds on every
// device.
export type ShowLocks = { 1: boolean; 2: boolean }

export const getShowLocks = async (eventId: string): Promise<ShowLocks> => {
  const { data, error } = await supabase
    .from('events')
    .select('show_set1_locked, show_set2_locked')
    .eq('id', eventId)
    .single()
  if (error) throw error
  return { 1: data.show_set1_locked, 2: data.show_set2_locked }
}

export const setShowLock = async (
  eventId: string,
  setNumber: 1 | 2,
  locked: boolean
): Promise<void> => {
  const { error } = await supabase
    .from('events')
    .update(setNumber === 1 ? { show_set1_locked: locked } : { show_set2_locked: locked })
    .eq('id', eventId)
  if (error) throw error
}

export const updateEventPerformerDietary = async (
  eventId: string,
  performerId: string,
  category: DietaryCategory | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ dietary_category: category })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

export const updateEventPerformerNeedsFood = async (
  eventId: string,
  performerId: string,
  needsFood: boolean
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ needs_food: needsFood })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

export const updateEventPerformerDietaryNotes = async (
  eventId: string,
  performerId: string,
  notes: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ dietary_requirements: notes })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// event_performers.notes was already wired into update_event_performer_via_token (the
// artist's own booking form, via applicationService's updateEventPerformerDetails) but never
// actually surfaced in that form's UI — free to repurpose here as the board's own travel-
// logistics note (e.g. "picking her up from the airport at 14:00") for the Travel & boende
// tab. Safe from being clobbered by the artist re-saving their form: that RPC only ever does
// `notes = COALESCE(p_notes, notes)`, and the artist form never sends p_notes at all.
// Direct feedback 2026-09-22.
export const updateEventPerformerTravelNotes = async (
  eventId: string,
  performerId: string,
  notes: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ notes })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// The board's own "where we're actually putting them" plan — separate from the artist's
// own stated needs (needsAccommodation/artistAccommodationNotes on AdminEventPerformerRow,
// sourced from casting_applications and read-only in that tab). Direct feedback 2026-09-22.
export const updateEventPerformerAccommodation = async (
  eventId: string,
  performerId: string,
  accommodation: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ accommodation })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// A second, separate note from the "where" field above — logistics like dates matter too
// (e.g. needing the room for extra nights for a +1), and cramming that into the same short
// "where" field made it read as one run-on thought. Direct feedback 2026-09-22.
export const updateEventPerformerAccommodationDetails = async (
  eventId: string,
  performerId: string,
  details: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ accommodation_details: details })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// Keyed on the composite (event_id, performer_id) — event_performers has no surrogate `id`
// column, so the generic updateRow() helper (which assumes one) can't be reused here.
export const schedulePerformerReveal = async (
  eventId: string,
  performerId: string,
  date: string | null
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ reveal_date: date })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// Only flips event_performers.is_revealed — a first-time performer also needs
// performers.is_approved set true (that's what actually gates the public_performers view),
// which the caller handles alongside this via performerService.togglePerformerVisibility
// when performer.is_approved is still false. Also used to walk a too-early reveal back
// (isRevealed: false) — deliberately doesn't touch is_approved either way when hiding again:
// a first-timer's profile was already approved by the initial reveal and staying approved
// is harmless, and a returning performer's profile was already approved regardless.
export const setPerformerRevealed = async (
  eventId: string,
  performerId: string,
  isRevealed: boolean
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ is_revealed: isRevealed })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

// A separate flag from is_revealed on purpose — is_revealed gates the public site, this
// just tracks the board's own checklist of who's had their reveal actually posted to
// social media, which can lag behind (or, via the failsafe above, get un-done) independent
// of site visibility.
export const setPerformerSocialPosted = async (
  eventId: string,
  performerId: string,
  socialPosted: boolean
): Promise<void> => {
  const { error } = await supabase
    .from('event_performers')
    .update({ social_posted: socialPosted })
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

export const getAdminEventDetails = async (slug: string) => {
  const { data, error } = await supabase
    .from('events')
    .select(
      `
      *,
      venues (id, name),
      public_photographers!events_photographer_id_fkey (id, name)
    `
    )
    .eq('slug', slug)
    .single()

  if (error) throw error
  return data
}

// CurrentEventContext only fetches id/title/event_start (fetchEventsForAdmin) — this is a
// light dedicated read for Contacts' venue-highlight feature, which needs the actual
// venue_id and shouldn't widen that shared context's query just for one consumer.
export const getEventVenueId = async (eventId: string): Promise<string | null> => {
  const { data, error } = await supabase
    .from('events')
    .select('venue_id')
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return data?.venue_id ?? null
}

export interface EventTicketSales {
  tickets_sold: number | null
  // How many tickets the venue allows for the show, to set the sales against
  available_tickets: number | null
  // The price of one ticket in SEK — the same column as the Price field in the event editor
  tickets_price: number | null
  // What the ticket sales brought into the account, in SEK, typed in by hand after the show
  // (see docs/event-ticket-payout.sql)
  ticket_payout: number | null
}

// Its own read for the same reason as getEventVenueId above: the shared event list only carries
// id, title and date.
export const getEventTicketSales = async (eventId: string): Promise<EventTicketSales> => {
  const { data, error } = await supabase
    .from('events')
    .select('tickets_sold, available_tickets, tickets_price, ticket_payout')
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return {
    tickets_sold: data?.tickets_sold ?? null,
    available_tickets: data?.available_tickets ?? null,
    tickets_price: data?.tickets_price == null ? null : Number(data.tickets_price),
    ticket_payout: data?.ticket_payout == null ? null : Number(data.ticket_payout),
  }
}

export interface EventPlaylists {
  // The pre-party playlist: before the show and between the acts.
  before_playlist: string | null
  afterparty_playlist: string | null
}

// Same reasoning as getEventVenueId above — Event Planning's Music section needs all three
// playlist fields, which CurrentEventContext's shared query doesn't carry. One row, all three
// columns, rather than three separate round trips.
export const getEventPlaylists = async (eventId: string): Promise<EventPlaylists> => {
  const { data, error } = await supabase
    .from('events')
    .select('before_playlist, afterparty_playlist')
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return {
    before_playlist: data?.before_playlist ?? null,
    afterparty_playlist: data?.afterparty_playlist ?? null,
  }
}

// Marketing's asset panel is the only place hashtags get edited now (removed from
// EventEditor.tsx as redundant — it's only ever needed here).
export const saveEventHashtags = async (eventId: string, hashtags: string): Promise<void> => {
  const { error } = await supabase.from('events').update({ hashtags }).eq('id', eventId)
  if (error) throw error
}

export const getAllVenues = async () => {
  const { data, error } = await supabase.from('venues').select('id, name').order('name')

  if (error) throw error
  return data
}

//=== CREATE ===//

export const createEvent = async (eventData: CreateEventInput): Promise<Event> => {
  const { data: insertedRow, error } = await supabase.from('events').insert([eventData]).single()

  if (error) throw error
  // supabase-js's array-literal insert() form loses the Row generic (typed as `never`) even
  // once `error` is ruled out above — cast once here instead of on every field access below.
  const data = insertedRow as Event

  // Seed each standing organizer's food row on this brand-new event, so the Food tab has
  // something to show/edit right away instead of starting empty for them every time —
  // direct feedback 2026-09-21 that the 4 show producers eat at every event too. Looked up
  // by email since staff_volunteers has no other link to STANDING_ORGANIZERS; best-effort
  // only — a hiccup here shouldn't fail event creation itself, and existing events got the
  // same seeding via a one-off SQL backfill instead of this code path.
  try {
    const { data: organizers, error: organizersError } = await supabase
      .from('staff_volunteers')
      .select('id, email')
      .in(
        'email',
        STANDING_ORGANIZERS.map((o) => o.email)
      )
    if (organizersError) throw organizersError
    if (organizers.length > 0) {
      const foodRows = organizers.map((sv) => ({
        event_id: data.id,
        staff_id: sv.id,
        needs_food: true,
        dietary_category:
          STANDING_ORGANIZERS.find((o) => o.email === sv.email)?.defaultDiet ?? 'all_eater',
      }))
      const { error: foodError } = await supabase.from('event_staff_food').insert(foodRows)
      if (foodError) throw foodError
    }
  } catch (err) {
    console.error('Kunde inte förifylla mat för arrangörer:', err)
  }

  // Seed the 3 show-program constants (see SHOW_CONSTANT_SEGMENTS) on this brand-new event
  // too — same best-effort, never-fail-event-creation approach as the organizer food
  // seeding above. Existing events got these via a one-off SQL backfill instead.
  try {
    const constantRows = SHOW_CONSTANT_SEGMENTS.map((segment, index) => ({
      event_id: data.id,
      performer_id: null,
      act_name: segment.title,
      set_number: segment.setNumber,
      is_constant: true,
      constant_key: segment.key,
      display_order: index,
    }))
    const { error: segmentsError } = await supabase.from('performer_acts').insert(constantRows)
    if (segmentsError) throw segmentsError
  } catch (err) {
    console.error('Kunde inte förifylla showens fasta moment:', err)
  }

  return data
}

export const createEventImage = async (eventData: CreateEventImageInput, isOldEvent: boolean) => {
  // The old board's archive table has no category column, so it never gets one
  const { data, error } = isOldEvent
    ? await supabase
        .from('old_event_images')
        .insert([{ ...eventData, category: undefined }])
        .single()
    : await supabase.from('event_images').insert([eventData]).single()

  if (error) throw error
  return data
}

//=== UPDATE ===///

export const updateEvent = (id: string, updatedData: Partial<CreateEventInput>) =>
  updateRow('events', id, updatedData as Record<string, unknown>)

export const toggleImageVisibility = (id: string, isVisible: boolean, isOldEvent: boolean) =>
  updateRow(isOldEvent ? 'old_event_images' : 'event_images', id, { is_visible: isVisible })

export const setEventImageOrder = (id: string, displayOrder: number, isOldEvent: boolean) =>
  updateRow(isOldEvent ? 'old_event_images' : 'event_images', id, { display_order: displayOrder })

// Photo category for the Stage / Mingle / Photobooth filter on the public event page (events only —
// the old board's archive has no category column).
export const setEventImageCategory = (id: string, category: string | null) =>
  updateRow('event_images', id, { category })

//=== DELETE ===///

export const deleteEventImage = async (imageId: string, publicId: string, isOldEvent: boolean) => {
  const table = isOldEvent ? 'old_event_images' : 'event_images'
  const { error } = await supabase.from(table).delete().eq('id', imageId)
  if (error) throw error

  await deleteFromCloudinary(publicId)
}

// The few event-level facts the printable documents need (CurrentEventContext only carries
// id/title/event_start — see getEventPlaylists above for the same dedicated-fetch pattern).
export interface EventScheduleInfo {
  event_start: string | null
  event_end: string | null
  location: string | null
}

export const getEventScheduleInfo = async (eventId: string): Promise<EventScheduleInfo> => {
  const { data, error } = await supabase
    .from('events')
    .select('event_start, event_end, location')
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return {
    event_start: data?.event_start ?? null,
    event_end: data?.event_end ?? null,
    location: data?.location ?? null,
  }
}

// Where the archive card crops an event's picture (0 = top, 100 = bottom). Needs the
// image_position_y column (supabase/migrations/20261222_image_position.sql).
export async function saveImagePosition(isOldEvent: boolean, id: string, y: number) {
  const { data, error } = await supabase
    .from(isOldEvent ? 'old_events' : 'events')
    .update({ image_position_y: y })
    .eq('id', id)
    .select('id')
  if (error) throw error
  // A blocked update (RLS) returns no error and no rows
  if (!data || data.length === 0) throw new Error('Image position was not saved')
}
