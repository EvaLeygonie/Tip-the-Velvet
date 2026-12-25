import type { Tables, TablesInsert, Enums, Database, Json } from './database.types'

//=== VIEWS ===//

export type Views<T extends keyof Database['public']['Views']> =
  Database['public']['Views'][T]['Row']

//=== TABLES ===//

export type Event = Tables<'events'>
export type OldEvent = Tables<'old_events'>
export type EventImage = Tables<'event_images'>
export type Performer = Tables<'performers'>
export type PublicPerformer = Views<'public_performers'>
export type PublicEventEntertainer = Views<'public_event_entertainers'>
export type EventPerformer = Tables<'event_performers'>
export type EventPayable = Tables<'event_payables'>
export type PayableFile = Tables<'event_payable_files'>
// The terms an admin and artist can change after booking. Only the keys that differ are stored.
export interface BookingTerms {
  fee?: number
  needs_travel?: boolean
  travel?: number
  needs_accommodation?: boolean
  act_ids?: string[]
}
export type PendingTerms = BookingTerms & { requested_at: string }
// Written by docs/booking-changes.sql; typed here because they are jsonb.
export type CastingApplication = Omit<
  Tables<'casting_applications'>,
  'pending_terms' | 'terms_log'
> & { pending_terms?: PendingTerms | null }
export type CastingApplicationAct = Tables<'casting_application_acts'>
export type CastingApplicationWithActs = CastingApplication & {
  casting_application_acts: CastingApplicationAct[]
}

// Columns get_casting_application_by_token actually selects off performer_acts once an
// act has been confirmed/migrated — a subset, not the full table row.
export interface ConfirmedActDetails {
  id: string
  act_name: string | null
  description_sv: string | null
  description_eng: string | null
  audio_files: Json
  stage_preparations: string | null
  pick_up_cleaning: string | null
  act_notes: string | null
}

// One entry in the RPC's 'acts' array — the submitted act plus its confirmed
// performer_acts data nested in (null until that specific act is migrated).
export type CastingApplicationActFull = CastingApplicationAct & {
  performer_acts: ConfirmedActDetails | null
}

// Full shape get_casting_application_by_token returns — what ArtistBookingPortal,
// BookingDecisionCard and BookedArtistForm all read from. Phase 10 (multi-act-casting-plan.md)
// dropped the old legacy singular 'performer_acts' key/act_id column — 'acts' (the per-act
// array) is the only source now.
export type CastingApplicationPortalData = CastingApplication & {
  events?: { id: string; title: string; event_start: string } | null
  performers?: { id: string; bio_sv: string | null; bio_eng: string | null } | null
  event_performers?: {
    dietary_requirements: string | null
    dietary_category: DietaryCategory | null
    travel_receipts: Json
    plus_one_name: string | null
    plus_one_email: string | null
    plus_one_needs_accommodation: boolean | null
    travel_covered: number | null
    travels_by_car: boolean | null
    artist_note: string | null
  } | null
  acts?: CastingApplicationActFull[]
}
export type StaffVolunteers = Tables<'staff_volunteers'>
export type Sponsors = Tables<'sponsors'>
export type Venue = Tables<'venues'>
export type Club = Tables<'clubs'>
export type VipManualEntry = Tables<'vip_manual_entries'>
export type EventStaffVolunteer = Tables<'event_staff_volunteers'>
export type PerformerAct = Tables<'performer_acts'>
export type Todo = Tables<'todos'>

//=== INSERTS ===//
export type CreateEventInput = TablesInsert<'events'>
export type CreateEventImageInput = TablesInsert<'event_images'>
export type CreatePerformerInput = TablesInsert<'performers'>
export type CreateStaffVolunteerInput = TablesInsert<'staff_volunteers'>
export type CreateSponsorInput = TablesInsert<'sponsors'>
export type CreateVenueInput = TablesInsert<'venues'>
export type CreateClubInput = TablesInsert<'clubs'>
export type CreateVipManualEntryInput = TablesInsert<'vip_manual_entries'>
export type CreateTodoInput = TablesInsert<'todos'>

// One act within a casting application submission — matches submit_casting_application's
// p_acts array shape.
export interface CastingApplicationActInput {
  act_title: string
  act_description: string
  video_url?: string | null
}

// Shape submitCastingApplication now takes, matching submit_casting_application's two
// jsonb params — replaces the old flat single-row insert now that one application can
// hold several acts (multi-act-casting-plan.md, Phase 4).
export interface CreateCastingApplicationInput {
  application: {
    event_id: string
    performer_name: string
    email: string
    phone: string
    city?: string | null
    country?: string | null
    promo_image_id?: string | null
    promo_text?: string | null
    photographer?: string | null
    language?: Language
    instagram_link?: string | null
    other_link?: string | null
    agreed_to_terms?: boolean
    requested_fee?: number | null
    needs_travel_costs?: boolean
    needs_accommodation?: boolean
    accommodation_notes?: string | null
    slug?: string | null
  }
  acts: CastingApplicationActInput[]
}

//=== ENUMS ===//
export type Language = Enums<'language'>
export type StaffVolunteerType = Enums<'staff_volunteer_type'>
export type SponsorType = Enums<'sponsor_type'>
export type EventStaffInvitationStatus = Enums<'event_staff_invitation_status'>
export type VipEntryCategory = Enums<'vip_entry_category'>
export type DietaryCategory = Enums<'dietary_category'>
export type VolunteerShift = Enums<'volunteer_shift'>
