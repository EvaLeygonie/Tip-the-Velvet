import { useRememberedTab } from '@/hooks/useRememberedTab'
import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import {
  getStaffVolunteers,
  getSponsors,
  getVenues,
  getClubs,
  createStaffVolunteer,
  createSponsor,
  createVenue,
  createClub,
  getStaffEventStatuses,
  getConfirmedSponsorIds,
  markStaffContacted,
  getStaffHistory,
} from '@/services/contactsService'
import type { StaffEventStatus } from '@/services/contactsService'
import { getEventVenueId } from '@/services/eventService'
import { updateRow, deleteRow } from '@/services/databaseService'
import type {
  StaffVolunteers,
  Sponsors,
  Venue,
  Club,
  StaffVolunteerType,
  SponsorType,
  CreateStaffVolunteerInput,
  CreateSponsorInput,
  CreateClubInput,
} from '@/types/types'
import {
  staffRoleLabel,
  sponsorTypeLabel as contactSponsorTypeLabel,
  type Translate,
} from '@/lib/contactLabels'
import { hasUnansweredStreak, type StaffHistoryEntry } from '@/lib/staffHistory'
import { EventPicker } from '@/components/admin/EventPicker'
import { ContactsToolbar } from '@/components/admin/contacts/ContactsToolbar'
import {
  ContactMailModal,
  type MailDraft,
  type MailRecipient,
} from '@/components/admin/contacts/ContactMailModal'
import { StaffVolunteerRow } from '@/components/admin/contacts/StaffVolunteerRow'
import { BoardMemberRow } from '@/components/admin/contacts/BoardMemberRow'
import { SponsorRow } from '@/components/admin/contacts/SponsorRow'
import { VenueRow } from '@/components/admin/contacts/VenueRow'
import { ClubRow } from '@/components/admin/contacts/ClubRow'

const ROLE_ORDER: StaffVolunteerType[] = [
  'photographer',
  'technician',
  'doorman',
  'dj',
  'stage_kitten',
  'entertainment',
  'volunteer',
  'other',
]

const SPONSOR_TYPE_ORDER: SponsorType[] = [
  'prize',
  'creation',
  'sales',
  'promo',
  'partner',
  'other',
]

const EMPTY_DRAFT: MailDraft = { subject: '', greeting: '', body: '' }

const blankStaff = (): StaffVolunteers => ({
  id: crypto.randomUUID(),
  name: '',
  email: null,
  phone: null,
  role: 'volunteer',
  role_details: null,
  link: null,
  fee: null,
  // Defaults true (not null) — the board never adds a real person here without already
  // having their explicit verbal/written consent, and createStaffVolunteer forces this true
  // on save regardless. Defaulting to null just made the draft UI show a misleading "no
  // consent on record" warning for the seconds before saving.
  agreed_to_terms: true,
  worked_with: null,
  is_favourite: false,
  board_note: null,
  language: 'sv',
  created_at: new Date().toISOString(),
})

const blankSponsor = (): Sponsors => ({
  id: crypto.randomUUID(),
  name: '',
  email: null,
  phone: null,
  sponsor_type: null,
  sponsor_details: null,
  logo_id: null,
  agreed_to_terms: null,
  has_sponsored: false,
  club_id: null,
  instagram_link: null,
  other_link: null,
  language: 'sv',
  created_at: new Date().toISOString(),
})

const blankVenue = (): Venue => ({
  id: crypto.randomUUID(),
  name: '',
  location: '',
  map_link: '',
  contact_person: null,
  email: null,
  phone: null,
  price: null,
  nearest_stop: null,
  practical_info_sv: null,
  practical_info_eng: null,
  door_code: null,
  has_hosted: false,
  language: 'sv',
  created_at: new Date().toISOString(),
})

const blankClub = (): Club => ({
  id: crypto.randomUUID(),
  name: '',
  organizers: null,
  instagram_link: null,
  website: null,
  location: null,
  region: null,
  notes: null,
  created_at: new Date().toISOString(),
})

export const AdminContacts = () => {
  const { t } = useLanguage()
  const { upcomingEvents, archivedEvents, selectedEventId } = useCurrentEvent()
  // Other admin pages link straight to a person/sponsor/venue here via
  // navigate(path, { state: { tab, search } }).
  const linkState = useLocation().state as {
    tab?: 'staff' | 'board' | 'sponsors' | 'venues' | 'clubs'
    search?: string
  } | null
  const linkedSearch = (tab: string) => (linkState?.tab === tab ? (linkState.search ?? '') : '')
  const [activeTab, setActiveTab] = useRememberedTab(
    'contacts',
    ['staff', 'board', 'sponsors', 'venues', 'clubs'] as const,
    'staff',
    linkState?.tab
  )
  const [loading, setLoading] = useState(true)

  // Local, not written back to CurrentEventContext — switching which event's status is
  // shown here shouldn't silently change what's selected on Casting/Event Planning too.
  // Defaults to the shared selection once it's loaded (CurrentEventContext fetches
  // independently of this page's own data, so it may not be ready on first render).
  const [statusEventId, setStatusEventId] = useState('')
  const [staffEventStatuses, setStaffEventStatuses] = useState<Record<string, StaffEventStatus>>({})
  const [confirmedSponsorIds, setConfirmedSponsorIds] = useState<Set<string>>(new Set())
  const [statusEventVenueId, setStatusEventVenueId] = useState<string | null>(null)

  const [staffHistory, setStaffHistory] = useState<Record<string, StaffHistoryEntry[]>>({})

  const refreshStaffHistory = async () => {
    try {
      setStaffHistory(await getStaffHistory())
    } catch (err) {
      console.error('Kunde inte hämta historik:', err)
    }
  }

  useEffect(() => {
    getStaffHistory()
      .then(setStaffHistory)
      .catch((err) => console.error('Kunde inte hämta historik:', err))
  }, [])

  // Defaults to the shared selection when that is upcoming, otherwise the next upcoming event. Past
  // events are only shown when picked by hand, so with no upcoming event the lists stay neutral.
  useEffect(() => {
    const syncDefault = () => {
      if (statusEventId) return
      const next = upcomingEvents.find((e) => e.id === selectedEventId) ?? upcomingEvents[0]
      if (next) setStatusEventId(next.id)
    }
    syncDefault()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId, upcomingEvents.length])

  useEffect(() => {
    if (!statusEventId) return
    const loadStatusEventData = async () => {
      try {
        const [staffStatuses, sponsorIds, venueId] = await Promise.all([
          getStaffEventStatuses(statusEventId),
          getConfirmedSponsorIds(statusEventId),
          getEventVenueId(statusEventId),
        ])
        setStaffEventStatuses(staffStatuses)
        setConfirmedSponsorIds(sponsorIds)
        setStatusEventVenueId(venueId)
      } catch (err) {
        console.error('Kunde inte hämta eventstatus:', err)
      }
    }
    loadStatusEventData()
  }, [statusEventId])

  const [staffRows, setStaffRows] = useState<StaffVolunteers[]>([])
  const [sponsorRows, setSponsorRows] = useState<Sponsors[]>([])
  const [venueRows, setVenueRows] = useState<Venue[]>([])
  const [clubRows, setClubRows] = useState<Club[]>([])

  const [staffDrafts, setStaffDrafts] = useState<StaffVolunteers[]>([])
  const [sponsorDrafts, setSponsorDrafts] = useState<Sponsors[]>([])
  const [venueDrafts, setVenueDrafts] = useState<Venue[]>([])
  const [clubDrafts, setClubDrafts] = useState<Club[]>([])

  const [staffSearch, setStaffSearch] = useState(() => linkedSearch('staff'))
  const [staffRoleFilter, setStaffRoleFilter] = useState('')
  const [staffWorkedWithOnly, setStaffWorkedWithOnly] = useState(false)
  const [sponsorSearch, setSponsorSearch] = useState(() => linkedSearch('sponsors'))
  const [sponsorTypeFilter, setSponsorTypeFilter] = useState('')
  const [venueHostedOnly, setVenueHostedOnly] = useState(false)
  const [sponsorSponsoredOnly, setSponsorSponsoredOnly] = useState(false)
  const [venueSearch, setVenueSearch] = useState(() => linkedSearch('venues'))
  const [clubSearch, setClubSearch] = useState('')
  const [clubRegionFilter, setClubRegionFilter] = useState('')

  const handleAddForActiveTab = () => {
    if (activeTab === 'staff') setStaffDrafts((prev) => [blankStaff(), ...prev])
    else if (activeTab === 'sponsors') setSponsorDrafts((prev) => [blankSponsor(), ...prev])
    else if (activeTab === 'venues') setVenueDrafts((prev) => [blankVenue(), ...prev])
    else if (activeTab === 'clubs') setClubDrafts((prev) => [blankClub(), ...prev])
  }

  const [mailTarget, setMailTarget] = useState<{
    recipients: MailRecipient[]
    defaultSv: MailDraft
    defaultEng: MailDraft
  } | null>(null)

  // Staff & Volunteers tab only — lets the board email several people (e.g. everyone
  // they're asking to cover the door) in one go instead of one-by-one.
  const [selectedStaffIds, setSelectedStaffIds] = useState<Set<string>>(new Set())
  const toggleStaffSelected = (id: string) =>
    setSelectedStaffIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const [staff, sponsors, venues, clubs] = await Promise.all([
          getStaffVolunteers(),
          getSponsors(),
          getVenues(),
          getClubs(),
        ])
        setStaffRows(staff)
        setSponsorRows(sponsors)
        setVenueRows(venues)
        setClubRows(clubs)
      } catch (err) {
        console.error('Kunde inte hämta kontakter:', err)
        toast.error(t('Kunde inte läsa in kontakter.', 'Could not load contacts.'))
      } finally {
        setLoading(false)
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const roleLabel = (role: StaffVolunteerType): string => staffRoleLabel(t, role)
  const sponsorTypeLabel = (type: SponsorType): string => contactSponsorTypeLabel(t, type)

  const refreshStaffEventStatuses = async () => {
    refreshStaffHistory()
    if (!statusEventId) return
    try {
      const statuses = await getStaffEventStatuses(statusEventId)
      setStaffEventStatuses(statuses)
    } catch (err) {
      console.error('Kunde inte hämta eventstatus:', err)
    }
  }

  const refreshConfirmedSponsorIds = async () => {
    if (!statusEventId) return
    try {
      const ids = await getConfirmedSponsorIds(statusEventId)
      setConfirmedSponsorIds(ids)
    } catch (err) {
      console.error('Kunde inte hämta sponsorstatus:', err)
    }
  }

  const statusEvent = upcomingEvents.find((e) => e.id === statusEventId)
  const pastStatusEvent = archivedEvents.find((e) => e.id === statusEventId)
  // Past events can only be picked on the staff tab, so they never colour sponsors or venues.
  const sponsorIdsShown = pastStatusEvent ? new Set<string>() : confirmedSponsorIds
  const venueIdShown = pastStatusEvent ? null : statusEventVenueId
  const confirmedSponsorCount = sponsorIdsShown.size
  // Emails are always about something still ahead, even while looking back at a past event.
  const mailEvent = statusEvent ?? upcomingEvents[0]
  // Board members have their own tab, so they aren't counted with the staff and volunteers.
  const boardIds = new Set(staffRows.filter((r) => r.role === 'board').map((r) => r.id))
  const countedStatuses = Object.entries(staffEventStatuses)
    .filter(([id]) => !boardIds.has(id))
    .map(([, status]) => status)
  const noAnswerCount = Object.entries(staffHistory).filter(
    ([id, list]) =>
      !boardIds.has(id) &&
      list.some((h) => h.eventId === statusEventId && h.outcome === 'no_answer')
  ).length
  const interestedCount = countedStatuses.filter((s) => s.status === 'interested').length
  const contactedCount = countedStatuses.filter((s) => s.contactedAt).length
  const confirmedCount = countedStatuses.filter((s) => s.status === 'confirmed').length
  const declinedCount = countedStatuses.filter((s) => s.status === 'declined').length
  const notNeededCount = countedStatuses.filter((s) => s.status === 'not_needed').length

  // Confirmed first, interested second, no-status third, declined/not-needed last — keeps
  // people who are settled either way (can't work, or we don't need them) out of the way
  // at the bottom, below anyone still worth asking. Whether someone's been contacted
  // doesn't affect rank — it's an independent signal, shown as its own badge/icon, not a
  // rung on this ladder.
  const byEventStatusFirst = <T extends { id: string }>(
    rows: T[],
    statuses: Record<string, StaffEventStatus>
  ): T[] => {
    const rank = (id: string) => {
      const status = statuses[id]?.status
      if (status === 'confirmed') return 0
      if (status === 'interested') return 1
      if (status === 'declined' || status === 'not_needed') return 4
      return hasUnansweredStreak(staffHistory[id] ?? []) ? 3 : 2
    }
    return [...rows].sort((a, b) => rank(a.id) - rank(b.id))
  }

  const byConfirmedFirst = <T extends { id: string }>(rows: T[], confirmedIds: Set<string>): T[] =>
    [...rows].sort((a, b) => Number(confirmedIds.has(b.id)) - Number(confirmedIds.has(a.id)))

  const roleOptions = ROLE_ORDER.map((role) => ({ value: role, label: roleLabel(role) }))
  const sponsorTypeOptions = SPONSOR_TYPE_ORDER.map((type) => ({
    value: type,
    label: sponsorTypeLabel(type),
  }))
  const clubOptions = [...clubRows]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((club) => ({ value: club.id, label: club.name }))

  // Board members get their own tab (see boardMembers below) — excluded here so they don't
  // also show up filed under a role in Staff & Volunteers. Direct feedback 2026-09-22.
  const filteredStaff = staffRows.filter((r) => {
    if (r.role === 'board') return false
    if (staffRoleFilter && r.role !== staffRoleFilter) return false
    if (staffWorkedWithOnly && !r.worked_with) return false
    if (!staffSearch) return true
    const q = staffSearch.toLowerCase()
    return [r.name, r.email, r.role_details].some((f) => f?.toLowerCase().includes(q))
  })

  const boardMembers = [...staffRows]
    .filter((r) => r.role === 'board')
    .sort((a, b) => a.name.localeCompare(b.name))

  const filteredSponsors = sponsorRows.filter((r) => {
    if (sponsorTypeFilter && r.sponsor_type !== sponsorTypeFilter) return false
    if (sponsorSponsoredOnly && !r.has_sponsored) return false
    if (!sponsorSearch) return true
    const q = sponsorSearch.toLowerCase()
    return [r.name, r.email, r.sponsor_details].some((f) => f?.toLowerCase().includes(q))
  })

  const filteredVenues = venueRows.filter((r) => {
    if (venueHostedOnly && !r.has_hosted) return false
    if (!venueSearch) return true
    const q = venueSearch.toLowerCase()
    return [r.name, r.location, r.contact_person, r.email].some((f) => f?.toLowerCase().includes(q))
  })

  const clubRegionOptions = [
    ...new Set(clubRows.map((r) => r.region).filter((r): r is string => !!r)),
  ]
    .sort()
    .map((region) => ({ value: region, label: region }))

  const filteredClubs = clubRows.filter((r) => {
    if (clubRegionFilter && r.region !== clubRegionFilter) return false
    if (!clubSearch) return true
    const q = clubSearch.toLowerCase()
    return [r.name, r.organizers, r.location, r.notes].some((f) => f?.toLowerCase().includes(q))
  })

  // Which clubs already have a linked sponsor row (sponsors.club_id) — see ClubRow's
  // "Sponsrar oss" badge.
  const linkedClubIds = new Set(
    sponsorRows.map((r) => r.club_id).filter((id): id is string => !!id)
  )

  //=== STAFF & VOLUNTEERS handlers ===///

  const handleSaveStaff = async (id: string, patch: Partial<StaffVolunteers>, isNew: boolean) => {
    if (isNew) {
      const created = await createStaffVolunteer(
        patch as Omit<CreateStaffVolunteerInput, 'agreed_to_terms'>
      )
      setStaffDrafts((prev) => prev.filter((d) => d.id !== id))
      setStaffRows((prev) => [...prev, created])
      toast.success(t('Kontakt tillagd!', 'Contact added!'))
    } else {
      const updated = await updateRow('staff_volunteers', id, patch)
      setStaffRows((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast.success(t('Sparat!', 'Saved!'))
    }
  }

  const handleDeleteStaff = async (id: string) => {
    await deleteRow('staff_volunteers', id)
    setStaffRows((prev) => prev.filter((r) => r.id !== id))
    toast.success(t('Raderad.', 'Deleted.'))
  }

  //=== SPONSORS handlers ===///

  const handleSaveSponsor = async (id: string, patch: Partial<Sponsors>, isNew: boolean) => {
    if (isNew) {
      const created = await createSponsor(patch as Omit<CreateSponsorInput, 'agreed_to_terms'>)
      setSponsorDrafts((prev) => prev.filter((d) => d.id !== id))
      setSponsorRows((prev) => [...prev, created])
      toast.success(t('Sponsor tillagd!', 'Sponsor added!'))
    } else {
      const updated = await updateRow('sponsors', id, patch)
      setSponsorRows((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast.success(t('Sparat!', 'Saved!'))
    }
  }

  const handleDeleteSponsor = async (id: string) => {
    await deleteRow('sponsors', id)
    setSponsorRows((prev) => prev.filter((r) => r.id !== id))
    toast.success(t('Raderad.', 'Deleted.'))
  }

  //=== VENUES handlers ===///

  const handleSaveVenue = async (id: string, patch: Partial<Venue>, isNew: boolean) => {
    if (isNew) {
      const created = await createVenue(patch as Venue)
      setVenueDrafts((prev) => prev.filter((d) => d.id !== id))
      setVenueRows((prev) => [...prev, created])
      toast.success(t('Plats tillagd!', 'Venue added!'))
    } else {
      const updated = await updateRow('venues', id, patch)
      setVenueRows((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast.success(t('Sparat!', 'Saved!'))
    }
  }

  const handleDeleteVenue = async (id: string) => {
    await deleteRow('venues', id)
    setVenueRows((prev) => prev.filter((r) => r.id !== id))
    toast.success(t('Raderad.', 'Deleted.'))
  }

  //=== CLUBS handlers ===///

  const handleSaveClub = async (id: string, patch: Partial<Club>, isNew: boolean) => {
    if (isNew) {
      const created = await createClub(patch as CreateClubInput)
      setClubDrafts((prev) => prev.filter((d) => d.id !== id))
      setClubRows((prev) => [...prev, created])
      toast.success(t('Klubb tillagd!', 'Club added!'))
    } else {
      const updated = await updateRow('clubs', id, patch)
      setClubRows((prev) => prev.map((r) => (r.id === id ? updated : r)))
      toast.success(t('Sparat!', 'Saved!'))
    }
  }

  const handleDeleteClub = async (id: string) => {
    await deleteRow('clubs', id)
    setClubRows((prev) => prev.filter((r) => r.id !== id))
    toast.success(t('Raderad.', 'Deleted.'))
  }

  //=== MAIL modal ===///

  // Category + upcoming event, e.g. "Volontär Pandaemonium" — skips the category when there
  // isn't one (venues have no type enum) and skips the event when none is selected yet.
  const buildMailSubject = (category: string | null): string =>
    [category, mailEvent?.title].filter(Boolean).join(' ')

  // Every Contacts email gets a Swedish and an English draft; the modal sends each recipient
  // the one matching their `language`. `categoryOf` is handed a fixed-language translator so
  // the subject's category label ("Volontär" / "Volunteer") matches its draft, not whichever
  // language the admin UI happens to be in.
  const svT: Translate = (sv) => sv
  const engT: Translate = (_sv, en) => en
  const buildMailDrafts = (
    categoryOf: (tr: Translate) => string | null,
    greeting: { sv: string; eng: string }
  ): { defaultSv: MailDraft; defaultEng: MailDraft } => ({
    defaultSv: {
      subject: buildMailSubject(categoryOf(svT)),
      greeting: greeting.sv,
      body: '\n\nVarma hälsningar,\nTip the Velvet',
    },
    defaultEng: {
      subject: buildMailSubject(categoryOf(engT)),
      greeting: greeting.eng,
      body: '\n\nWarmly,\nTip the Velvet',
    },
  })
  const NAME_GREETING = { sv: 'Hej {name}!', eng: 'Hi {name}!' }

  const openMailModalForSponsor = (row: Sponsors) => {
    if (!row.email) return
    setMailTarget({
      recipients: [{ name: row.name, email: row.email, language: row.language }],
      ...buildMailDrafts(
        (tr) => (row.sponsor_type ? contactSponsorTypeLabel(tr, row.sponsor_type) : null),
        NAME_GREETING
      ),
    })
  }

  const openMailModalForVenue = (row: Venue) => {
    if (!row.email) return
    setMailTarget({
      recipients: [{ name: row.name, email: row.email, language: row.language }],
      ...buildMailDrafts(() => null, NAME_GREETING),
    })
  }

  // Volunteers only, per feedback — a full "Hej Förnamn Efternamn," reads too formal for
  // this group specifically. Sponsors/venues keep the full-name greeting above. Carries
  // staffId through to mailTarget so handleMailSent can record "contacted" for whichever
  // event Contacts is currently showing statuses for.
  const openMailModalForVolunteer = (row: StaffVolunteers) => {
    if (!row.email) return
    setMailTarget({
      recipients: [
        {
          name: row.name,
          email: row.email,
          language: row.language,
          greetingName: row.name.trim().split(/\s+/)[0],
          staffId: row.id,
        },
      ],
      ...buildMailDrafts((tr) => staffRoleLabel(tr, row.role), NAME_GREETING),
    })
  }

  // "Email selected" — everyone currently ticked in the Staff & Volunteers tab who has an
  // email on file, sent as one shared draft per language instead of one-by-one.
  const openMailModalForSelectedStaff = () => {
    const rows = staffRows.filter((r) => selectedStaffIds.has(r.id) && r.email)
    if (rows.length === 0) return
    const roles = new Set(rows.map((r) => r.role))
    setMailTarget({
      recipients: rows.map((r) => ({
        name: r.name,
        email: r.email as string,
        language: r.language,
        staffId: r.id,
      })),
      ...buildMailDrafts((tr) => (roles.size === 1 ? staffRoleLabel(tr, rows[0].role) : null), {
        sv: 'Hej allihopa!',
        eng: 'Hi everyone!',
      }),
    })
  }

  // Fired once the whole send batch settles (see ContactMailModal's onSent) — records "we've
  // reached out to this person about this event" for every recipient that actually went
  // through, so the board stops relying on "interested" as a stand-in for "I emailed them."
  // Always safe to call regardless of current status: markStaffContacted only ever touches
  // invited_at, never status, so this can never downgrade a real interested/declined/
  // not_needed/confirmed answer.
  const handleMailSent = async (results: { recipient: { staffId?: string }; ok: boolean }[]) => {
    setSelectedStaffIds(new Set())
    const staffIds = results
      .filter((r) => r.ok && r.recipient.staffId)
      .map((r) => r.recipient.staffId as string)
    if (staffIds.length === 0 || !mailEvent) return
    try {
      await Promise.all(staffIds.map((id) => markStaffContacted(mailEvent.id, id)))
      await refreshStaffEventStatuses()
    } catch (err) {
      console.error('Kunde inte markera som kontaktad:', err)
    }
  }

  const renderRoleSection = (role: StaffVolunteerType, rows: StaffVolunteers[]) => {
    if (rows.length === 0) return null
    const sectionInterested = rows.filter(
      (r) => staffEventStatuses[r.id]?.status === 'interested'
    ).length
    const sectionConfirmed = rows.filter(
      (r) => staffEventStatuses[r.id]?.status === 'confirmed'
    ).length
    return (
      <div key={role} className="space-y-3 pt-4">
        <div className="flex items-center justify-between border-b border-accent/10 pb-2">
          <h5 className="font-decorative text-base text-foreground/80">{roleLabel(role)}</h5>
          <div className="flex items-center gap-3">
            {(sectionInterested > 0 || sectionConfirmed > 0) && (
              <span className="text-[11px] font-mono flex items-center gap-1.5">
                {sectionInterested > 0 && (
                  <span className="text-sky-400">
                    {sectionInterested} {t('intresserade', 'interested')}
                  </span>
                )}
                {sectionInterested > 0 && sectionConfirmed > 0 && (
                  <span className="text-foreground/30">·</span>
                )}
                {sectionConfirmed > 0 && (
                  <span className="text-green-400">
                    {sectionConfirmed} {t('bekräftade', 'confirmed')}
                  </span>
                )}
              </span>
            )}
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full border bg-accent/10 border-accent/30 text-accent">
              {rows.length}
            </span>
          </div>
        </div>
        <div className="space-y-3">
          {byEventStatusFirst(rows, staffEventStatuses).map((row) => (
            <StaffVolunteerRow
              key={row.id}
              row={row}
              roleOptions={roleOptions}
              onSave={handleSaveStaff}
              onDelete={handleDeleteStaff}
              onEmail={openMailModalForVolunteer}
              eventStatus={staffEventStatuses[row.id]}
              onEventStatusChanged={refreshStaffEventStatuses}
              history={staffHistory[row.id]}
              statusEventId={statusEventId}
              actionEventId={mailEvent?.id}
              isPastEvent={!!pastStatusEvent}
              selected={selectedStaffIds.has(row.id)}
              onToggleSelect={toggleStaffSelected}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="bg-glow-spot" />
      <h1>{t('Kontakter', 'Contacts')}</h1>
      <div className="gold-divider" />

      <EventPicker
        value={activeTab !== 'staff' && pastStatusEvent ? '' : statusEventId}
        onChange={setStatusEventId}
        upcomingOnly={activeTab !== 'staff'}
      />
      {activeTab === 'staff' && statusEventId && (
        <div className="flex flex-wrap items-center justify-center gap-3 -mt-4 text-sm">
          <span className="text-sky-400">
            {interestedCount} {t('intresserade', 'interested')}
          </span>
          <span className="text-foreground/40">·</span>
          <span className="text-violet-400">
            {contactedCount} {t('kontaktade', 'contacted')}
          </span>
          <span className="text-foreground/40">·</span>
          <span className="text-orange-400">
            {noAnswerCount} {t('utan svar', 'no answer')}
          </span>
          <span className="text-foreground/40">·</span>
          <span className="text-green-400">
            {confirmedCount} {t('bekräftade', 'confirmed')}
          </span>
          <span className="text-foreground/40">·</span>
          <span className="text-amber-400">
            {notNeededCount} {t('ej aktuella', 'not needed')}
          </span>
          <span className="text-foreground/40">·</span>
          <span className="text-red-400">
            {declinedCount} {t('kan inte', "can't work")}
          </span>
        </div>
      )}
      {activeTab === 'sponsors' && statusEventId && !pastStatusEvent && (
        <p className="text-center -mt-4 text-sm text-green-400">
          {confirmedSponsorCount} {t('bekräftade', 'confirmed')}
        </p>
      )}

      <div className="max-w-5xl mx-auto my-6 lg:relative">
        <div className="flex gap-2 justify-center flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={
              activeTab === 'staff'
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {t('Personal & Volontärer', 'Staff & Volunteers')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sponsors')}
            className={
              activeTab === 'sponsors'
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {t('Sponsorer', 'Sponsors')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('venues')}
            className={
              activeTab === 'venues'
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {t('Platser', 'Venues')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('clubs')}
            className={
              activeTab === 'clubs'
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {t('Klubbar', 'Clubs')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('board')}
            className={
              activeTab === 'board'
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {t('Styrelse', 'Board')}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading-container">
          <div className="loading-text">{t('Öppnar ridån...', 'Opening the curtain...')}</div>
        </div>
      ) : (
        <div className="max-w-5xl mx-auto">
          {activeTab === 'staff' && (
            <>
              <ContactsToolbar
                searchValue={staffSearch}
                onSearchChange={setStaffSearch}
                searchPlaceholder={t(
                  'Sök namn, e-post, detaljer...',
                  'Search name, email, details...'
                )}
                filterValue={staffRoleFilter}
                onFilterChange={setStaffRoleFilter}
                filterOptions={roleOptions}
                filterAllLabel={t('Alla roller', 'All roles')}
                toggleValue={staffWorkedWithOnly}
                onToggleChange={setStaffWorkedWithOnly}
                toggleLabel={t('Har jobbat med oss', 'Worked with us before')}
                onAdd={handleAddForActiveTab}
                addLabel={t('Lägg till', 'Add')}
              />
              {selectedStaffIds.size > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-3 mb-3 text-sm">
                  <span className="text-foreground/70">
                    {t(`${selectedStaffIds.size} valda`, `${selectedStaffIds.size} selected`)}
                  </span>
                  <button
                    type="button"
                    onClick={openMailModalForSelectedStaff}
                    className="flex items-center gap-1.5 text-xs py-1.5 px-3 border border-accent/20 rounded text-accent hover:bg-accent hover:text-black transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {t('Mejla valda', 'Email selected')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStaffIds(new Set())}
                    className="text-xs text-foreground/50 hover:text-foreground/80 underline"
                  >
                    {t('Avmarkera alla', 'Clear selection')}
                  </button>
                </div>
              )}

              <div className="space-y-3"></div>
              {filteredStaff.length === 0 && staffDrafts.length === 0 ? (
                <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
                  {t('Inga kontakter hittades.', 'No contacts found.')}
                </div>
              ) : (
                ROLE_ORDER.map((role) =>
                  renderRoleSection(
                    role,
                    filteredStaff.filter((r) => r.role === role)
                  )
                )
              )}
            </>
          )}

          {activeTab === 'board' && (
            <div className="space-y-2">
              {boardMembers.length === 0 ? (
                <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
                  {t('Inga styrelsemedlemmar hittades.', 'No board members found.')}
                </div>
              ) : (
                boardMembers.map((row) => (
                  <BoardMemberRow
                    key={row.id}
                    row={row}
                    onSave={(id, patch) => handleSaveStaff(id, patch, false)}
                    onDelete={handleDeleteStaff}
                    onEmail={openMailModalForVolunteer}
                  />
                ))
              )}
            </div>
          )}

          {activeTab === 'sponsors' && (
            <>
              <ContactsToolbar
                searchValue={sponsorSearch}
                onSearchChange={setSponsorSearch}
                searchPlaceholder={t(
                  'Sök namn, e-post, detaljer...',
                  'Search name, email, details...'
                )}
                filterValue={sponsorTypeFilter}
                onFilterChange={setSponsorTypeFilter}
                filterOptions={sponsorTypeOptions}
                filterAllLabel={t('Alla typer', 'All types')}
                toggleValue={sponsorSponsoredOnly}
                onToggleChange={setSponsorSponsoredOnly}
                toggleLabel={t('Har sponsrat oss', 'Has sponsored us')}
                onAdd={handleAddForActiveTab}
                addLabel={t('Lägg till', 'Add')}
              />
              <div className="space-y-3">
                {filteredSponsors.length === 0 && sponsorDrafts.length === 0 ? (
                  <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
                    {t('Inga sponsorer hittades.', 'No sponsors found.')}
                  </div>
                ) : (
                  byConfirmedFirst(filteredSponsors, sponsorIdsShown).map((row) => (
                    <SponsorRow
                      key={row.id}
                      row={row}
                      sponsorTypeOptions={sponsorTypeOptions}
                      clubOptions={clubOptions}
                      onSave={handleSaveSponsor}
                      onDelete={handleDeleteSponsor}
                      onEmail={openMailModalForSponsor}
                      isConfirmedForEvent={sponsorIdsShown.has(row.id)}
                      onConfirmed={refreshConfirmedSponsorIds}
                      actionEventId={mailEvent?.id}
                    />
                  ))
                )}
              </div>
            </>
          )}

          {activeTab === 'venues' && (
            <>
              <ContactsToolbar
                searchValue={venueSearch}
                onSearchChange={setVenueSearch}
                searchPlaceholder={t(
                  'Sök namn, plats, kontakt...',
                  'Search name, location, contact...'
                )}
                toggleValue={venueHostedOnly}
                onToggleChange={setVenueHostedOnly}
                toggleLabel={t('Vi har haft fest här', "We've held a party here")}
                onAdd={handleAddForActiveTab}
                addLabel={t('Lägg till', 'Add')}
              />
              <div className="space-y-3">
                {filteredVenues.length === 0 && venueDrafts.length === 0 ? (
                  <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
                    {t('Inga platser hittades.', 'No venues found.')}
                  </div>
                ) : (
                  filteredVenues.map((row) => (
                    <VenueRow
                      key={row.id}
                      row={row}
                      onSave={handleSaveVenue}
                      onDelete={handleDeleteVenue}
                      onEmail={openMailModalForVenue}
                      isBookedForEvent={row.id === venueIdShown}
                    />
                  ))
                )}
              </div>
            </>
          )}

          {activeTab === 'clubs' && (
            <>
              <ContactsToolbar
                searchValue={clubSearch}
                onSearchChange={setClubSearch}
                searchPlaceholder={t(
                  'Sök namn, arrangörer, plats...',
                  'Search name, organizers, location...'
                )}
                filterValue={clubRegionFilter}
                onFilterChange={setClubRegionFilter}
                filterOptions={clubRegionOptions}
                filterAllLabel={t('Alla regioner', 'All regions')}
                onAdd={handleAddForActiveTab}
                addLabel={t('Lägg till', 'Add')}
              />
              <div className="space-y-3">
                {filteredClubs.length === 0 && clubDrafts.length === 0 ? (
                  <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
                    {t('Inga klubbar hittades.', 'No clubs found.')}
                  </div>
                ) : (
                  filteredClubs.map((row) => (
                    <ClubRow
                      key={row.id}
                      row={row}
                      onSave={handleSaveClub}
                      onDelete={handleDeleteClub}
                      isLinkedSponsor={linkedClubIds.has(row.id)}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* "Lägg till" opens the new contact's form in a modal instead of a loose row at the top of
          the list; closing it discards the draft (the form's own Cancel does the same). */}
      {(() => {
        const drafts =
          activeTab === 'staff'
            ? staffDrafts
            : activeTab === 'sponsors'
              ? sponsorDrafts
              : activeTab === 'venues'
                ? venueDrafts
                : activeTab === 'clubs'
                  ? clubDrafts
                  : []
        if (drafts.length === 0) return null
        const closeDrafts = () => {
          if (activeTab === 'staff') setStaffDrafts([])
          else if (activeTab === 'sponsors') setSponsorDrafts([])
          else if (activeTab === 'venues') setVenueDrafts([])
          else if (activeTab === 'clubs') setClubDrafts([])
        }
        return (
          <div
            className="fixed inset-0 z-50 flex justify-center bg-black/70 p-4 overflow-y-auto"
            onClick={closeDrafts}
          >
            <div
              className="w-full max-w-3xl my-auto bg-background rounded-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-3">
                {activeTab === 'staff' &&
                  staffDrafts.map((d) => (
                    <StaffVolunteerRow
                      key={d.id}
                      row={d}
                      isNew
                      roleOptions={roleOptions}
                      onSave={handleSaveStaff}
                      onDelete={handleDeleteStaff}
                      onEmail={openMailModalForVolunteer}
                      onCancelNew={(id) =>
                        setStaffDrafts((prev) => prev.filter((d2) => d2.id !== id))
                      }
                    />
                  ))}
                {activeTab === 'sponsors' &&
                  sponsorDrafts.map((d) => (
                    <SponsorRow
                      key={d.id}
                      row={d}
                      isNew
                      sponsorTypeOptions={sponsorTypeOptions}
                      clubOptions={clubOptions}
                      onSave={handleSaveSponsor}
                      onDelete={handleDeleteSponsor}
                      onEmail={openMailModalForSponsor}
                      onCancelNew={(id) =>
                        setSponsorDrafts((prev) => prev.filter((d2) => d2.id !== id))
                      }
                    />
                  ))}
                {activeTab === 'venues' &&
                  venueDrafts.map((d) => (
                    <VenueRow
                      key={d.id}
                      row={d}
                      isNew
                      onSave={handleSaveVenue}
                      onDelete={handleDeleteVenue}
                      onEmail={openMailModalForVenue}
                      onCancelNew={(id) =>
                        setVenueDrafts((prev) => prev.filter((d2) => d2.id !== id))
                      }
                    />
                  ))}
                {activeTab === 'clubs' &&
                  clubDrafts.map((d) => (
                    <ClubRow
                      key={d.id}
                      row={d}
                      isNew
                      onSave={handleSaveClub}
                      onDelete={handleDeleteClub}
                      onCancelNew={(id) =>
                        setClubDrafts((prev) => prev.filter((d2) => d2.id !== id))
                      }
                    />
                  ))}
              </div>
            </div>
          </div>
        )
      })()}

      <ContactMailModal
        isOpen={!!mailTarget}
        onClose={() => setMailTarget(null)}
        recipients={mailTarget?.recipients ?? []}
        defaultSv={mailTarget?.defaultSv ?? EMPTY_DRAFT}
        defaultEng={mailTarget?.defaultEng ?? EMPTY_DRAFT}
        onSent={handleMailSent}
      />
    </div>
  )
}
