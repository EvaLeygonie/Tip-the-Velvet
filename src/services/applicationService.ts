import type { AudioTrackItem, ReceiptItem } from '@/components/applications/booked-artist/types'
import { supabase } from '@/lib/supabase'
import type { Json } from '@/types/database.types'
import type {
  Event,
  CastingApplication,
  CastingApplicationWithActs,
  CastingApplicationPortalData,
  CreateCastingApplicationInput,
  CreateStaffVolunteerInput,
  CreateSponsorInput,
  DietaryCategory,
  BookingTerms,
} from '@/types/types'

//=== READ ===///

export const getEventWithCasting = async (): Promise<Event[]> => {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('has_casting_call', true)
    .eq('status', 'published')
    .order('casting_call_deadline', { ascending: false })

  if (error) throw error
  return data || []
}

export const getApplicationsFromEvent = async (
  eventId: string
): Promise<CastingApplicationWithActs[]> => {
  const { data, error } = await supabase
    .from('casting_applications')
    .select('*, casting_application_acts(*)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export type CastingApplicationWithEvent = CastingApplication & {
  event: Pick<Event, 'id' | 'title'> | null
}

// Dashboard's "new applications" overview needs casting applications across every event, not
// one at a time like getApplicationsFromEvent above (which AdminCasting.tsx uses per
// currently-selected event) — a separate function rather than an optional-eventId parameter
// on that one, since the two callers want genuinely different shapes (acts joined in vs. the
// event's own title joined in).
export const getRecentCastingApplications = async (): Promise<CastingApplicationWithEvent[]> => {
  const { data, error } = await supabase
    .from('casting_applications')
    .select('*, event:events(id, title)')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []) as unknown as CastingApplicationWithEvent[]
}

export const getCastingApplicationByToken = async (id: string, token: string | null) => {
  if (!token) {
    throw new Error('Access token saknas i URL:en.')
  }

  // Går via en SECURITY DEFINER-funktion (inte en direkt .select()) så att RLS aldrig
  // behöver tillåta anon att läsa tabellen rakt av.
  const { data, error } = await supabase.rpc('get_casting_application_by_token', {
    p_id: id,
    p_token: token,
  })

  if (error) throw error
  return data as unknown as CastingApplicationPortalData
}

//=== CREATE ===///

export const submitCastingApplication = async (
  input: CreateCastingApplicationInput
): Promise<string> => {
  const { data, error } = await supabase.rpc('submit_casting_application', {
    p_application: input.application as unknown as Json,
    p_acts: input.acts as unknown as Json,
  })

  if (error) throw error
  return data as unknown as string
}

// staff_volunteers only has an INSERT policy for anon (no SELECT — the public roster isn't
// publicly readable), so .select() after insert would fail: PostgREST reads the row back
// to return it, and that read gets rejected by RLS even though the insert itself was fine.
// Generating the id client-side sidesteps needing a read-back at all.
// Someone who already applied (same name and email) has their record updated instead of being
// duplicated or turned away, and their interest is added to the event. The database does it,
// see docs/volunteer-reapply.sql, because the public may not read or update contacts.
export const submitJoinApplication = async (
  application: CreateStaffVolunteerInput,
  eventId: string | null
): Promise<void> => {
  const { error } = await supabase.rpc('submit_join_application', {
    p_name: application.name,
    p_email: application.email ?? '',
    p_phone: application.phone ?? '',
    p_role: application.role ?? 'volunteer',
    p_role_details: application.role_details ?? '',
    p_link: application.link ?? '',
    p_language: application.language ?? 'sv',
    p_event_id: eventId ?? undefined,
  })

  if (!error) return
  // PGRST202: the function isn't in the database yet, so save the way the form used to.
  if (error.code !== 'PGRST202') throw error

  const id = crypto.randomUUID()
  const insert = await supabase.from('staff_volunteers').insert({ ...application, id })
  if (insert.error) throw insert.error

  if (eventId) {
    // A bonus flag on top of the application, so failing it doesn't fail the submission.
    const interest = await supabase
      .from('event_staff_invitations')
      .insert({ event_id: eventId, staff_id: id, status: 'interested' })
    if (interest.error) console.error('Kunde inte spara eventintresse:', interest.error)
  }
}

export const submitSponsorApplication = async (application: CreateSponsorInput): Promise<void> => {
  const { error } = await supabase.from('sponsors').insert(application)

  if (error) throw error
}

// Skickar bekräftelsemail via Netlify Edge Function (application-confirmation.ts).
// `deadline` används bara av castingflödet, men skickas alltid med — mottagaren ignorerar
// den annars.
export const sendApplicationConfirmationEmail = async (
  name: string,
  email: string,
  language: string,
  type: 'casting' | 'staff' | 'sponsor' | 'artist',
  deadline?: string
): Promise<boolean> => {
  try {
    const response = await fetch('/api/application-confirmation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, language, type, deadline }),
    })
    return response.ok
  } catch (error) {
    console.error('Nätverksfel vid sändning av mail:', error)
    return false
  }
}

//=== UPDATE ===///

// No token RPC needed here — the admin is already behind Supabase Auth, and
// `authenticated` already has full ALL access to casting_application_acts (Phase 1 RLS).
export const updateActSelection = async (actId: string, isSelected: boolean): Promise<void> => {
  const { error } = await supabase
    .from('casting_application_acts')
    .update({ is_selected: isSelected })
    .eq('id', actId)

  if (error) throw error
}

export const updateApplicationStatus = async (
  id: string,
  newStatus: CastingApplication['review_status']
): Promise<void> => {
  const { error } = await supabase
    .from('casting_applications')
    .update({ review_status: newStatus })
    .eq('id', id)

  if (error) throw error
}

export const updateApplicationNotes = async (id: string, notes: string): Promise<void> => {
  const { error } = await supabase
    .from('casting_applications')
    .update({ admin_notes: notes })
    .eq('id', id)

  if (error) throw error
}

export const updateApplicationLogistics = async (
  id: string,
  initialReplySent: boolean,
  bookingStatus: CastingApplication['booking_status'],
  proposedFee?: number,
  needsTravelCosts?: boolean,
  travelCostAmount?: number,
  needsAccommodation?: boolean,
  lineupRole?: CastingApplication['lineup_role']
): Promise<void> => {
  const updateData: {
    initial_reply_sent: boolean
    booking_status: CastingApplication['booking_status']
    proposed_fee?: number
    needs_travel_costs?: boolean
    travel_cost_amount?: number
    needs_accommodation?: boolean
    lineup_role?: CastingApplication['lineup_role']
  } = {
    initial_reply_sent: initialReplySent,
    booking_status: bookingStatus,
  }

  if (proposedFee !== undefined) {
    updateData.proposed_fee = proposedFee
  }
  if (needsTravelCosts !== undefined) {
    updateData.needs_travel_costs = needsTravelCosts
  }
  if (travelCostAmount !== undefined) {
    updateData.travel_cost_amount = travelCostAmount
  }
  if (needsAccommodation !== undefined) {
    updateData.needs_accommodation = needsAccommodation
  }
  if (lineupRole !== undefined) {
    updateData.lineup_role = lineupRole
  }

  const { error } = await supabase.from('casting_applications').update(updateData).eq('id', id)

  if (error) throw error
}

// Once an application is confirmed, its casting_applications fields (fee/travel/role) and
// the resulting event_performers row are two separate records — editing the former here
// doesn't automatically touch the latter. Called alongside updateApplicationLogistics
// whenever the application being edited is already booking_status = 'confirmed', so an
// admin correction after the fact (an artist stepping in for someone who backed out, a fee
// renegotiated by email, etc.) actually reaches what the artist's own profile/booking
// reflects, instead of silently only updating the application record.
export const syncConfirmedBookingTerms = async (
  eventId: string,
  performerId: string,
  updates: {
    finalFee?: number
    travelCovered?: number
    lineupRole?: CastingApplication['lineup_role']
  }
): Promise<void> => {
  const updateData: {
    final_fee?: number
    travel_covered?: number
    lineup_role?: CastingApplication['lineup_role']
  } = {}

  if (updates.finalFee !== undefined) updateData.final_fee = updates.finalFee
  if (updates.travelCovered !== undefined) updateData.travel_covered = updates.travelCovered
  if (updates.lineupRole !== undefined) updateData.lineup_role = updates.lineupRole

  if (Object.keys(updateData).length === 0) return

  const { error } = await supabase
    .from('event_performers')
    .update(updateData)
    .eq('event_id', eventId)
    .eq('performer_id', performerId)

  if (error) throw error
}

export interface CancelBookingResult {
  performer_deleted: boolean
}

// Admin removing a confirmed artist — deletes their event_performers/performer_acts for
// this event, resets act selection on the application, and (only if the performer has no
// footprint left at any other event — i.e. was effectively new for this booking) deletes
// the performers row entirely too. See cancel_confirmed_booking's own comment for the
// full behavior; this just wraps the RPC call.
export const cancelConfirmedBooking = async (
  applicationId: string,
  newReviewStatus: CastingApplication['review_status']
): Promise<CancelBookingResult> => {
  const { data, error } = await supabase.rpc('cancel_confirmed_booking', {
    p_application_id: applicationId,
    p_new_review_status: newReviewStatus,
  })

  if (error) throw error
  return data as unknown as CancelBookingResult
}

export interface MigrationResult {
  performer_id: string
  act_id: string
}

export const confirmAndMigrateArtist = async (
  app: CastingApplication,
  finalFee: number,
  travelCovered: number
): Promise<MigrationResult> => {
  if (!app.access_token) {
    throw new Error('Access token saknas på ansökan.')
  }

  const { data, error } = await supabase.rpc('confirm_and_migrate_artist', {
    p_application_id: app.id,
    p_access_token: app.access_token,
    p_final_fee: finalFee,
    p_travel_covered: travelCovered,
  })

  if (error) {
    console.error('Kunde inte migrera och bekräfta artist:', error)
    throw error
  }

  return data as unknown as MigrationResult
}

// The two functions from docs/booking-changes.sql (cast until the types are regenerated).
const callRpc = async (name: string, args: Record<string, unknown>): Promise<void> => {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    fn: string,
    params: Record<string, unknown>
  ) => PromiseLike<{ error: Error | null }>
  const { error } = await rpc(name, args)
  if (error) throw error
}

export type BookingTermsAction = 'request' | 'save' | 'agree' | 'withdraw' | 'confirm'

export const bookingTermsAdmin = (
  applicationId: string,
  action: BookingTermsAction,
  terms: BookingTerms = {}
) =>
  callRpc('booking_terms_admin', {
    p_application_id: applicationId,
    p_action: action,
    p_terms: terms,
  })

export const acceptBookingChange = (applicationId: string, token: string, requestedAt: string) =>
  callRpc('accept_booking_change', {
    p_application_id: applicationId,
    p_token: token,
    p_requested_at: requestedAt,
  })

export interface PerformerBioInput {
  bio_sv?: string
  bio_eng?: string
}

// Skiljs medvetet från performerService.updatePerformer, som ArtistForm.tsx:s separata
// (token-lösa) self-edit-flöde använder — ändra inte den för att "fixa" det här.
export const updatePerformerBioViaToken = async (
  performerId: string,
  token: string,
  bio: PerformerBioInput
): Promise<void> => {
  const { error } = await supabase.rpc('update_performer_bio_via_token', {
    p_performer_id: performerId,
    p_access_token: token,
    p_bio_sv: bio.bio_sv,
    p_bio_eng: bio.bio_eng,
  })

  if (error) throw error
}

export interface EventPerformerDetailsInput {
  dietary_requirements?: string
  // null (not undefined) when no category is picked — JSON.stringify drops undefined-valued
  // keys entirely, which used to make the RPC call omit p_dietary_category altogether and
  // trip PGRST203 ("could not choose the best candidate function") against an old, now-
  // obsolete overload of update_event_performer_via_token that predates this parameter.
  // Sending an explicit null keeps the key in the request body so PostgREST can only match
  // the current overload.
  dietary_category?: DietaryCategory | null
  travel_receipts?: ReceiptItem[]
  travel_covered?: number
  notes?: string
  plus_one_name?: string
  plus_one_email?: string
  // Artist self-reports traveling by car — no receipt to upload in that case, just a sum
  // (still travel_covered) paid out alongside their fee. Direct feedback 2026-09-22, the
  // Florence Shimmermore/Morau Amour carpooling case.
  travels_by_car?: boolean
  // A free-text note the artist can leave for the board (e.g. "Travel with Florence
  // Shimmermore") — distinct from event_performers.notes, which is the board's own note and
  // never sent by this form (see updateEventPerformerTravelNotes's comment). Direct feedback
  // 2026-09-22.
  artist_note?: string
  // Only meaningful alongside a plus-one — whether that +1 also needs a place to sleep
  // (Luminous Starling's partner case), so the board doesn't only plan housing for the
  // artist themselves. Direct feedback 2026-09-22.
  plus_one_needs_accommodation?: boolean
}

export const updateEventPerformerDetails = async (
  eventId: string,
  performerId: string,
  token: string,
  details: EventPerformerDetailsInput
): Promise<void> => {
  const { error } = await supabase.rpc('update_event_performer_via_token', {
    p_event_id: eventId,
    p_performer_id: performerId,
    p_access_token: token,
    p_dietary_requirements: details.dietary_requirements,
    // The old overload without this parameter is gone now (dropped from the database), so
    // there's only one signature left to match — no longer need an explicit null to force
    // PostgREST's hand the way updateEventPerformerDetails' own comment used to require.
    p_dietary_category: details.dietary_category ?? undefined,
    p_travel_receipts: details.travel_receipts as unknown as Json,
    p_travel_covered: details.travel_covered,
    p_notes: details.notes,
    p_plus_one_name: details.plus_one_name,
    p_plus_one_email: details.plus_one_email,
    p_travels_by_car: details.travels_by_car,
    p_artist_note: details.artist_note,
    p_plus_one_needs_accommodation: details.plus_one_needs_accommodation,
  })

  if (error) throw error
}

export interface PerformerActInput {
  act_name?: string
  description_sv?: string
  description_eng?: string
  audio_files?: AudioTrackItem[]
  stage_preparations?: string
  pick_up_cleaning?: string
  act_notes?: string
}

export const updatePerformerAct = async (
  actId: string,
  token: string,
  actData: PerformerActInput
): Promise<void> => {
  const { error } = await supabase.rpc('update_performer_act_via_token', {
    p_act_id: actId,
    p_access_token: token,
    p_act_name: actData.act_name,
    p_description_sv: actData.description_sv,
    p_description_eng: actData.description_eng,
    p_audio_files: actData.audio_files as unknown as Json,
    p_stage_preparations: actData.stage_preparations,
    p_pick_up_cleaning: actData.pick_up_cleaning,
    p_act_notes: actData.act_notes,
  })

  if (error) {
    console.error('Kunde inte uppdatera akt-information:', error)
    throw error
  }
}
