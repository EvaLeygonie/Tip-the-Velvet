import { useState, useEffect, useRef, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users,
  Gift,
  Drama,
  AlertTriangle,
  UtensilsCrossed,
  Music2,
  Disc3,
  CheckCircle2,
  Car,
  Hotel,
  Mail,
  Download,
  DoorOpen,
  PencilLine,
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { getStaffVolunteers, getSponsors } from '@/services/contactsService'
import {
  getRecentCastingApplications,
  getApplicationsFromEvent,
  type CastingApplicationWithEvent,
} from '@/services/applicationService'
import {
  getEventStaffForAdmin,
  getEventActsForAdmin,
  getEventPerformersForAdmin,
  getEventPlaylists,
  getEventSponsorsForAdmin,
} from '@/services/eventService'
import type {
  AdminEventPerformerRow,
  AdminEventActRow,
  AdminEventStaffRow,
  AdminEventSponsorRow,
  EventPlaylists,
} from '@/services/eventService'
import {
  getTodos,
  createTodo,
  setTodoDone,
  updateTodo,
  setTodoOrder,
  deleteTodo,
  deleteTodosForEvent,
  renewRecurringTodo,
} from '@/services/todoService'
import {
  archivePrintList,
  getUnarchivedPastEvents,
  type PrintEvent,
} from '@/services/printListService'
import { getRecentFeedback, type RecentFeedback } from '@/services/feedbackService'
import { StarRating } from '@/components/feedback/StarRating'
import { TodoListCard } from '@/components/admin/dashboard/TodoListCard'
import { CastingMailAlerts } from '@/components/admin/dashboard/CastingMailAlerts'
import { ShowNightAlerts } from '@/components/admin/dashboard/ShowNightAlerts'
import { UnansweredChanges } from '@/components/admin/dashboard/UnansweredChanges'
import { ToPrintCard } from '@/components/admin/dashboard/ToPrintCard'
import { SiteImagesCard } from '@/components/admin/dashboard/SiteImagesCard'
import { EventHighlightCard } from '@/components/admin/dashboard/EventHighlightCard'
import { MissingInfoModal, type MissingInfoFilter } from '@/components/admin/MissingInfoModal'
import { actHasMusic } from '@/lib/actMusic'
import {
  countUncoveredDoorWindows,
  findUnplacedDoorStaff,
  isDoorStaffRow,
  planDoorShifts,
  type DoorSlot,
} from '@/lib/eventInfo'
import { getDoorSlots, getInfoLinkToken, infoLinkUrl } from '@/services/eventInfoService'
import { collectMissingInfo, type MissingInfoPerson } from '@/lib/missingInfo'
import { missingMusicItems } from '@/components/admin/event-plan/musicCoverage'
import {
  FIXED_STAFF_ROLES,
  PRIZE_SLOT_COUNT,
  type EventPlanTab,
} from '@/components/admin/event-plan/constants'
import { groupStaffRowsByPerson } from '@/lib/staffRowGrouping'
import { staffRoleLabel, sponsorTypeLabel } from '@/lib/contactLabels'
import { formatDate } from '@/lib/utils'
import {
  downloadEventDocuments,
  loadEventDocContext,
  type EventDocumentId,
} from '@/lib/eventDocuments'
import { DownloadDocumentsModal } from '@/components/admin/dashboard/DownloadDocumentsModal'
import type { StaffVolunteers, Sponsors, Todo, CastingApplicationWithActs } from '@/types/types'

// Just what the Dashboard's own highlight cards need per event — deliberately narrower than
// the Event Plan page's own full status strip (which this used to reuse wholesale). Direct
// feedback 2026-09-21: showing the exact same cards twice was redundant; the Dashboard's job
// is to flag that something needs attention, not restate the whole breakdown.
interface EventOverviewData {
  eventId: string
  eventTitle: string
  hasCastingCall: boolean
  performers: AdminEventPerformerRow[]
  acts: AdminEventActRow[]
  staffRows: AdminEventStaffRow[]
  sponsorRows: AdminEventSponsorRow[]
  playlists: EventPlaylists
  applications: CastingApplicationWithActs[]
  doorSlots: DoorSlot[]
  volunteerInfoToken: string | null
}

interface MissingInfoTarget {
  eventId: string
  eventTitle: string
  filter: MissingInfoFilter
  people: MissingInfoPerson[]
  doorPlan: ReturnType<typeof planDoorShifts>
}

const NEW_WINDOW_DAYS = 7

// created_at is the only timestamp either table has — no reviewed/seen flag exists yet, so
// "new" is a plain rolling window rather than "since you last looked."
const isRecent = (createdAt: string): boolean => {
  const cutoff = Date.now() - NEW_WINDOW_DAYS * 24 * 60 * 60 * 1000
  return new Date(createdAt).getTime() >= cutoff
}

// Module-level (not inline in the component body) so the render body never calls the
// impure Date constructor/Date.now() directly — same reasoning as isRecent above.
const isOverdue = (dueDate: string): boolean => dueDate < new Date().toISOString().slice(0, 10)
const isDueSoon = (dueDate: string): boolean => {
  const weekOut = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return dueDate <= weekOut
}

// Splits an event's highlight cards into rows of at most 4 — used only once there are
// enough cards that a single flex-wrap row would break unpredictably depending on card
// widths/viewport. Each row centers independently, so a shorter final row (e.g. 2 of 6, or
// 3 of 7) lands centered under the row above instead of hugging the left edge. Direct
// feedback 2026-09-22.
const chunk = <T,>(items: T[], size: number): T[][] => {
  const rows: T[][] = []
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size))
  return rows
}

export const AdminDashboard = () => {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const { upcomingEvents, archivedEvents, draftEvents, setSelectedEventId } = useCurrentEvent()
  const [staffVolunteers, setStaffVolunteers] = useState<StaffVolunteers[]>([])
  const [sponsors, setSponsors] = useState<Sponsors[]>([])
  const [castingApplications, setCastingApplications] = useState<CastingApplicationWithEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [eventOverviews, setEventOverviews] = useState<EventOverviewData[]>([])
  const [eventOverviewsLoading, setEventOverviewsLoading] = useState(true)
  const [todos, setTodos] = useState<Todo[]>([])
  // The newest ratings and reviews guests left on the feedback page
  const [recentFeedback, setRecentFeedback] = useState<RecentFeedback[]>([])
  // Past events whose "To print" list hasn't been archived yet
  const [pastPrintEvents, setPastPrintEvents] = useState<PrintEvent[]>([])
  const [docsTarget, setDocsTarget] = useState<EventOverviewData | null>(null)
  const [isDownloadingDocs, setIsDownloadingDocs] = useState(false)
  const [missingInfoTarget, setMissingInfoTarget] = useState<MissingInfoTarget | null>(null)
  // Scroll target for the warning icon below — jumps straight to the to-do lists instead of
  // making the admin hunt for whichever list the due-soon item actually lives in. Direct
  // feedback 2026-09-22: the old "Deadlines inom en vecka" banner (a full heading + card per
  // item at the very top of the page) felt too aggressive next to the rest of the dashboard.
  const todoSectionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [staff, sponsorRows, castingRows, todoRows, pastPrint, feedbackRows] =
          await Promise.all([
            getStaffVolunteers(),
            getSponsors(),
            getRecentCastingApplications(),
            getTodos(),
            // Optional: never let the print lists stop the rest of the Dashboard from loading
            getUnarchivedPastEvents().catch(() => [] as PrintEvent[]),
            getRecentFeedback().catch(() => [] as RecentFeedback[]),
          ])
        setStaffVolunteers(staff)
        setSponsors(sponsorRows)
        setCastingApplications(castingRows)
        setTodos(todoRows)
        setPastPrintEvents(pastPrint)
        setRecentFeedback(feedbackRows)
      } catch (err) {
        console.error('Kunde inte hämta nya ansökningar:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // display_order only breaks ties within tasks that share the same due_date (including
  // "no date" as its own shared value) — appended to the end of that specific group's
  // existing tasks, so a brand-new (or newly-moved) one doesn't unexpectedly jump to the
  // front. Tasks on different dates never compete for order at all; the date itself decides
  // that. Direct feedback 2026-09-21: event-related tasks that all share the event's date
  // needed a way to be manually ordered against each other too, not just dateless ones.
  const nextOrderInGroup = (listTodos: Todo[], dueDate: string | null): number => {
    const existing = listTodos.filter((td) => td.due_date === dueDate).map((td) => td.display_order)
    return existing.length > 0 ? Math.max(...existing) + 1 : 0
  }

  const handleAddTodo = async (
    listTodos: Todo[],
    title: string,
    eventId: string | null,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean
  ) => {
    const display_order = nextOrderInGroup(listTodos, dueDate)
    const created = await createTodo({
      title,
      event_id: eventId,
      due_date: dueDate,
      details,
      display_order,
      is_recurring: isRecurring,
    })
    setTodos((prev) => [...prev, created])
  }
  // A feedback task added by hand (feedback given in person, in the guestbook ...), for the event the
  // form asked about
  const handleAddFeedbackTodo = async (
    eventId: string,
    title: string,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean
  ) => {
    const sameList = todos.filter((td) => td.source === 'feedback' && td.event_id === eventId)
    const created = await createTodo({
      title,
      event_id: eventId,
      due_date: dueDate,
      details,
      display_order: nextOrderInGroup(sameList, dueDate),
      is_recurring: isRecurring,
      source: 'feedback',
    })
    setTodos((prev) => [...prev, created])
  }
  const handleEditTodo = async (
    listTodos: Todo[],
    id: string,
    title: string,
    dueDate: string | null,
    details: string | null,
    isRecurring: boolean
  ) => {
    const original = listTodos.find((td) => td.id === id)
    const others = listTodos.filter((td) => td.id !== id)
    const patch = {
      title,
      due_date: dueDate,
      details,
      is_recurring: isRecurring,
      // Only re-slotted when the date itself actually changed — editing just the title/
      // details of a task you've already manually positioned shouldn't silently move it.
      ...(original?.due_date !== dueDate
        ? { display_order: nextOrderInGroup(others, dueDate) }
        : {}),
    }
    await updateTodo(id, patch)
    setTodos((prev) => prev.map((td) => (td.id === id ? { ...td, ...patch } : td)))
  }
  const handleToggleTodo = async (id: string, isDone: boolean) => {
    const todo = todos.find((td) => td.id === id)
    // Completing a recurring todo renews it for next year right away instead of leaving it
    // sitting "done" in the list — see renewRecurringTodo's own comment.
    if (isDone && todo?.is_recurring && todo.due_date) {
      const due_date = await renewRecurringTodo(id, todo.due_date)
      setTodos((prev) =>
        prev.map((td) => (td.id === id ? { ...td, due_date, is_done: false } : td))
      )
      return
    }
    await setTodoDone(id, isDone)
    setTodos((prev) => prev.map((td) => (td.id === id ? { ...td, is_done: isDone } : td)))
  }
  const handleSetTodoDueDate = async (listTodos: Todo[], id: string, dueDate: string | null) => {
    const patch = {
      due_date: dueDate,
      display_order: nextOrderInGroup(
        listTodos.filter((td) => td.id !== id),
        dueDate
      ),
    }
    await updateTodo(id, patch)
    setTodos((prev) => prev.map((td) => (td.id === id ? { ...td, ...patch } : td)))
  }
  const handleDeleteTodo = async (id: string) => {
    await deleteTodo(id)
    setTodos((prev) => prev.filter((td) => td.id !== id))
  }

  const handleArchivePrintList = async (eventId: string) => {
    try {
      await archivePrintList(eventId)
      setPastPrintEvents((prev) => prev.filter((evt) => evt.id !== eventId))
    } catch (err) {
      console.error('Kunde inte arkivera utskriftslistan:', err)
      toast.error(t('Kunde inte arkivera listan.', 'Could not archive the list.'))
    }
  }

  const handleClearEventTodos = async (eventId: string) => {
    await deleteTodosForEvent(eventId)
    setTodos((prev) => prev.filter((td) => td.event_id !== eventId))
  }

  // Scoped to whichever list (one event's tasks, or the org-wide ones) the arrow was clicked
  // in — the caller passes that list's own already-filtered todos, same idea as
  // handleMoveAct on the Show Planning tab swapping two adjacent display_order values. Only
  // ever swaps within tasks sharing the same due_date as the one being moved (dated tasks on
  // different dates never show arrows toward each other at all — see TodoListCard).
  const handleMoveTodo = async (listTodos: Todo[], id: string, direction: -1 | 1) => {
    const target = listTodos.find((td) => td.id === id)
    if (!target) return
    const sorted = listTodos
      .filter((td) => !td.is_done && td.due_date === target.due_date)
      .sort((a, b) => a.display_order - b.display_order)
    const index = sorted.findIndex((td) => td.id === id)
    const otherIndex = index + direction
    if (index === -1 || otherIndex < 0 || otherIndex >= sorted.length) return
    const a = sorted[index]
    const b = sorted[otherIndex]
    try {
      await Promise.all([setTodoOrder(a.id, b.display_order), setTodoOrder(b.id, a.display_order)])
      setTodos((prev) =>
        prev.map((td) => {
          if (td.id === a.id) return { ...td, display_order: b.display_order }
          if (td.id === b.id) return { ...td, display_order: a.display_order }
          return td
        })
      )
    } catch (err) {
      console.error('Kunde inte ändra ordning:', err)
    }
  }

  // Overdue or due within a week — the same threshold TodoListCard's own per-item coloring
  // uses. Drives the small warning icon at the top of the page (red if anything's actually
  // overdue, amber otherwise) that scrolls straight to the to-do lists — a full banner
  // listing every item here at the very top felt too aggressive next to the rest of the
  // dashboard (direct feedback 2026-09-22, replacing the original "surface it all up top"
  // version from the same feedback thread).
  const upcomingDeadlines = todos
    .filter((td) => !td.is_done && td.due_date)
    .filter((td) => isDueSoon(td.due_date as string))
    .sort((a, b) => (a.due_date as string).localeCompare(b.due_date as string))

  // A plain string key, not the upcomingEvents array itself, as the effect dependency — the
  // array is a fresh reference every render from CurrentEventContext, which would otherwise
  // refetch every event's staff/acts/performers on every render.
  const upcomingEventIdsKey = upcomingEvents.map((e) => e.id).join(',')

  useEffect(() => {
    const loadOverviews = async () => {
      if (!upcomingEventIdsKey) {
        setEventOverviewsLoading(false)
        setEventOverviews([])
        return
      }
      setEventOverviewsLoading(true)
      try {
        const overviews = await Promise.all(
          upcomingEvents.map(async (evt): Promise<EventOverviewData> => {
            const [
              performersData,
              acts,
              staffRows,
              playlists,
              sponsorRows,
              applications,
              doorSlots,
              volunteerInfoToken,
            ] = await Promise.all([
              getEventPerformersForAdmin(evt.id),
              getEventActsForAdmin(evt.id),
              getEventStaffForAdmin(evt.id),
              getEventPlaylists(evt.id),
              getEventSponsorsForAdmin(evt.id),
              evt.has_casting_call ? getApplicationsFromEvent(evt.id) : Promise.resolve([]),
              // Info-hub data is optional here — never let it break the Dashboard.
              getDoorSlots(evt.id).catch(() => [] as DoorSlot[]),
              getInfoLinkToken(evt.id, 'volunteer').catch(() => null),
            ])
            return {
              eventId: evt.id,
              eventTitle: evt.title,
              hasCastingCall: evt.has_casting_call,
              performers: performersData.performers,
              acts,
              staffRows,
              sponsorRows,
              playlists,
              applications,
              doorSlots,
              volunteerInfoToken,
            }
          })
        )
        setEventOverviews(overviews)
      } catch (err) {
        console.error('Kunde inte hämta eventöversikt:', err)
      } finally {
        setEventOverviewsLoading(false)
      }
    }
    loadOverviews()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingEventIdsKey])

  // Deep-links straight to the tab that actually shows the detail behind a highlight card,
  // rather than always landing on the default Bemanning tab — see AdminEventPlan.tsx's own
  // useLocation read of this state.
  const goToEventPlan = (eventId: string, tab: EventPlanTab) => {
    setSelectedEventId(eventId)
    navigate('/admin/event-plan', { state: { tab } })
  }
  // Casting, show planning and travel & accommodation are the artist tabs of the Event plan page.
  const goToArtistBooking = (eventId: string, tab: 'casting' | 'show' | 'travel') => {
    setSelectedEventId(eventId)
    navigate('/admin/event-plan', { state: { tab } })
  }
  const goToCasting = (eventId: string) => goToArtistBooking(eventId, 'casting')

  // One panel for every "someone still owes us something" email (food, stage notes, travel
  // receipts): each person is asked once, in their own language, for everything they're
  // missing. The card clicked only decides which filter the panel opens on. Receipts are
  // left out while casting still needs attention — same gate as the receipts card below.
  // Door staff (guest-list volunteers) whose name isn't on any door slot yet.
  const unplacedDoorStaff = (ov: EventOverviewData) => {
    if (ov.doorSlots.length === 0) return []
    const door = new Map<string, { id: string; name: string }>()
    for (const r of ov.staffRows.filter(isDoorStaffRow)) {
      door.set(r.staff.id, { id: r.staff.id, name: r.staff.name })
    }
    return findUnplacedDoorStaff(
      Array.from(door.values()),
      ov.doorSlots.map((s) => s.volunteer_name)
    )
  }

  const openMissingInfo = (
    ov: EventOverviewData,
    includeReceipts: boolean,
    filter: MissingInfoFilter
  ) => {
    const doorStaffCount = new Set(ov.staffRows.filter(isDoorStaffRow).map((r) => r.staff.id)).size
    setMissingInfoTarget({
      eventId: ov.eventId,
      eventTitle: ov.eventTitle,
      filter,
      people: collectMissingInfo({
        performers: ov.performers,
        acts: ov.acts,
        groupedStaff: groupStaffRowsByPerson(ov.staffRows),
        applications: ov.applications,
        includeReceipts,
        unplacedDoorStaffIds: new Set(unplacedDoorStaff(ov).map((p) => p.id)),
        volunteerInfoLink: ov.volunteerInfoToken ? infoLinkUrl(ov.volunteerInfoToken) : null,
      }),
      doorPlan: planDoorShifts(ov.doorSlots, doorStaffCount),
    })
  }

  // The chosen show documents — one as a PDF, several as one ZIP. Built by the same
  // generators as the Event Plan page's own buttons, see lib/eventDocuments.ts.
  const downloadChosenDocuments = async (ov: EventOverviewData, ids: EventDocumentId[]) => {
    setIsDownloadingDocs(true)
    try {
      const ctx = await loadEventDocContext(
        {
          t,
          eventTitle: ov.eventTitle,
          eventStart: upcomingEvents.find((e) => e.id === ov.eventId)?.event_start,
          acts: ov.acts,
          performers: ov.performers,
          groupedStaff: groupStaffRowsByPerson(ov.staffRows),
        },
        ov.eventId
      )
      await downloadEventDocuments(ids, ctx)
      setDocsTarget(null)
    } catch (err) {
      console.error('Kunde inte skapa dokumenten:', err)
      toast.error(t('Kunde inte skapa dokumenten.', 'Could not create the documents.'))
    } finally {
      setIsDownloadingDocs(false)
    }
  }

  // An event's own to-do list: tasks made from guest feedback live in the Feedback section instead.
  const eventTodos = (eventId: string) =>
    todos.filter((td) => td.event_id === eventId && td.source !== 'feedback')

  // The "New applications" rows lead to the application itself: the casting page with that
  // application highlighted, or the contacts list searched for that person or sponsor.
  const openCastingApplication = (row: CastingApplicationWithEvent) => {
    if (row.event_id) setSelectedEventId(row.event_id)
    navigate('/admin/event-plan', { state: { tab: 'casting', applicationId: row.id } })
  }
  const openContact = (tab: 'staff' | 'sponsors', name: string) =>
    navigate('/admin/contacts', { state: { tab, search: name } })

  const newStaff = staffVolunteers
    .filter((row) => isRecent(row.created_at))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const newSponsors = sponsors
    .filter((row) => isRecent(row.created_at))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  const newCastingApplications = castingApplications
    .filter((row) => isRecent(row.created_at))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const noNewApplications =
    newCastingApplications.length + newStaff.length + newSponsors.length === 0

  return (
    <div className="page-shell">
      <div className="bg-glow-spot" />
      <h1>Dashboard</h1>
      <div className="gold-divider" />

      <CastingMailAlerts />
      <ShowNightAlerts onOpen={goToEventPlan} />
      {/* Only shows still to come: a change for a past one no longer needs chasing */}
      <UnansweredChanges
        applications={castingApplications.filter((app) =>
          upcomingEvents.some((evt) => evt.id === app.event_id)
        )}
        onOpen={openCastingApplication}
      />

      {!loading && upcomingDeadlines.length > 0 && (
        <div className="flex justify-center mt-4 mb-2">
          <button
            type="button"
            onClick={() =>
              todoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            title={t(
              `${upcomingDeadlines.length} deadline(ar) inom en vecka — klicka för att gå till att-göra-listan`,
              `${upcomingDeadlines.length} deadline(s) within a week — click to go to the to-do list`
            )}
            className={`flex items-center gap-1.5 py-1.5 px-3 rounded-full border text-sm transition-colors ${
              upcomingDeadlines.some((td) => isOverdue(td.due_date as string))
                ? 'text-red-500 border-red-500/40 hover:bg-red-500/10'
                : 'text-amber-400 border-amber-500/40 hover:bg-amber-500/10'
            }`}
          >
            <AlertTriangle className="h-5 w-5 shrink-0" />
            {t('Deadlines', 'Deadlines')}
          </button>
        </div>
      )}

      {draftEvents.length > 0 && (
        <div className="max-w-md mx-auto mt-8 space-y-3">
          <h2 className="font-decorative text-2xl text-accent text-center whitespace-nowrap">
            {t('Utkast', 'Drafts')}
          </h2>
          <div className="admin-panel velvet-surface p-4 space-y-2">
            {draftEvents.map((evt) => {
              // What's still missing before the event can be announced
              const missing = [
                !evt.event_start && t('datum', 'date'),
                !evt.venue_id && t('plats', 'venue'),
                !evt.image_id && t('bild', 'image'),
                !evt.description_sv?.trim() &&
                  !evt.description_eng?.trim() &&
                  t('beskrivning', 'description'),
              ].filter(Boolean) as string[]
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => navigate(`/admin/event-editor/${evt.slug}`)}
                  className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 text-left py-2 px-3 rounded border border-accent/20 hover:bg-accent/10 transition-colors"
                >
                  <PencilLine className="h-4 w-4 shrink-0 text-accent/70" />
                  <span className="text-foreground">{evt.title}</span>
                  <span className="text-xs text-foreground/50">
                    {evt.event_start
                      ? evt.event_start.split('T')[0]
                      : t('Inget datum ännu', 'No date yet')}
                  </span>
                  <span className="text-xs text-amber-400 ml-auto">
                    {missing.length > 0
                      ? t(`Saknas: ${missing.join(', ')}`, `Missing: ${missing.join(', ')}`)
                      : t('Redo att publicera', 'Ready to publish')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {!eventOverviewsLoading && eventOverviews.length > 0 && (
        <div className="max-w-5xl mx-auto mt-8 space-y-6">
          {eventOverviews.map((ov) => {
            // Manual/constant segments (performer_id: null) are excluded — see
            // handleEmailMissingNotes above for the same carve-out.
            const missingNotesCount = new Set(
              ov.acts
                .filter((a) => a.performer_id && !a.stage_preparations && !a.pick_up_cleaning)
                .map((a) => a.performer_id)
            ).size
            // Performers plus staff/volunteers who need food but have no dietary category yet
            // — same headcount EventProgressOverview's own "Mat" card uses. Direct feedback
            // 2026-09-21: this card only ever counted artists, not the staff side too.
            const groupedStaff = groupStaffRowsByPerson(ov.staffRows)
            // Artists with at least one act that has no song entry yet — not to be confused
            // with the "Musik" card below, which is the staff side (playlists/musicians).
            // Manual show segments (no performer_id) are exempt, same as stage notes.
            const missingActMusicCount = new Set(
              ov.acts
                .filter((a) => a.performer_id && !actHasMusic(a.audio_files))
                .map((a) => a.performer_id)
            ).size
            const missingFoodCount =
              ov.performers.filter((p) => p.needs_food && !p.dietary_category).length +
              groupedStaff.filter((p) => p.needs_food && !p.dietary_category).length
            const missingMusic = missingMusicItems(t, ov.staffRows, {
              hasPrePartyPlaylist: Boolean(ov.playlists.before_playlist?.trim()),
              hasAfterpartyPlaylist: Boolean(ov.playlists.afterparty_playlist?.trim()),
            })
            const missingRoles = FIXED_STAFF_ROLES.filter(
              (role) => !ov.staffRows.some((r) => r.role === role)
            )
            // Two-state "Sponsorer" card, 2026-09-22: red/orange while the 4 prize slots
            // aren't all filled, then a second orange state once they are but not everyone
            // has actually handed over their prize yet (needed at the latest on the event
            // day) — only turning green once both are true.
            const prizeSponsors = ov.sponsorRows.filter((r) => r.role === 'prize')
            const missingSponsorSlots = Math.max(0, PRIZE_SLOT_COUNT - prizeSponsors.length)
            const missingSponsorPrices = prizeSponsors.filter((r) => !r.has_gotten_price).length
            // One generic "unfinished casting business" flag rather than a breakdown —
            // direct feedback 2026-09-21: the specific reason doesn't need to show on the
            // Dashboard, just that the Casting page has something to look at. True while
            // either some applications still haven't been reviewed, or some "yes"
            // applications haven't been resolved to confirmed/declined yet. Only checked at
            // all for events actually running an open casting call (hasCastingCall) —
            // nothing to review otherwise.
            const needsCastingAttention =
              ov.hasCastingCall &&
              (ov.applications.some((a) => a.review_status === 'pending') ||
                ov.applications.some(
                  (a) =>
                    a.review_status === 'yes' &&
                    a.booking_status !== 'confirmed' &&
                    a.booking_status !== 'declined'
                ))
            // Travel & boende only becomes relevant once casting is fully resolved —
            // chasing receipts/housing for artists who might still get bumped from the
            // lineup is wasted effort. Gated on !needsCastingAttention below. Direct
            // feedback 2026-09-22.
            // travels_by_car artists get a lump sum paid with their fee instead of a
            // receipt — never "missing" one. Direct feedback 2026-09-22.
            const missingReceipts = ov.performers.filter(
              (p) =>
                p.needsTravelCosts &&
                !p.travels_by_car &&
                !(Array.isArray(p.travel_receipts) && p.travel_receipts.length > 0)
            )
            const travelNeededCount = ov.performers.filter((p) => p.needsTravelCosts).length
            const missingHousingRows = ov.performers.filter(
              (p) => p.needsAccommodation && !p.accommodation?.trim()
            )
            const accommodationNeededRows = ov.performers.filter((p) => p.needsAccommodation)
            // Headcount, not row count — a performer traveling with a +1 who also needs
            // accommodation counts as 2 people to house, not 1. Direct feedback 2026-09-22,
            // the Luminous Starling case (her partner pushed a 4-person event to 5).
            const accommodationHeadcount = (rows: AdminEventPerformerRow[]) =>
              rows.reduce((sum, p) => sum + 1 + (p.plus_one_needs_accommodation ? 1 : 0), 0)
            const missingHousingCount = accommodationHeadcount(missingHousingRows)
            const accommodationNeededCount = accommodationHeadcount(accommodationNeededRows)

            // Only ever cards for something actually missing — an event with nothing
            // outstanding shows one plain confirmation line instead of a wall of green
            // checkmarks. Direct feedback 2026-09-21.
            const cards: {
              key: string
              label: string
              value: string
              icon: ReactNode
              onClick: () => void
              onEmailAll?: () => void
              emailTitle?: string
            }[] = []
            if (needsCastingAttention) {
              cards.push({
                key: 'casting',
                label: t('Casting', 'Casting'),
                value: t('Kräver uppmärksamhet', 'Needs attention'),
                icon: <Drama className="h-4 w-4 shrink-0" />,
                onClick: () => goToCasting(ov.eventId),
              })
            }
            if (missingNotesCount > 0) {
              cards.push({
                key: 'notes',
                label: t('Scenanteckningar', 'Stage notes'),
                value: t(
                  `Saknas: ${missingNotesCount} artister`,
                  `Missing: ${missingNotesCount} artists`
                ),
                icon: <Drama className="h-4 w-4 shrink-0" />,
                onClick: () => goToArtistBooking(ov.eventId, 'show'),
                onEmailAll: () => openMissingInfo(ov, !needsCastingAttention, 'notes'),
                emailTitle: t('Be om saknad information', 'Ask for missing info'),
              })
            }
            if (missingActMusicCount > 0) {
              cards.push({
                key: 'act_music',
                label: t('Akternas musik', 'Act music'),
                value: t(
                  `Saknas: ${missingActMusicCount} artister`,
                  `Missing: ${missingActMusicCount} artists`
                ),
                icon: <Disc3 className="h-4 w-4 shrink-0" />,
                onClick: () => goToArtistBooking(ov.eventId, 'show'),
                onEmailAll: () => openMissingInfo(ov, !needsCastingAttention, 'music'),
                emailTitle: t('Be om saknad information', 'Ask for missing info'),
              })
            }
            if (missingFoodCount > 0) {
              cards.push({
                key: 'food',
                label: t('Matpreferenser', 'Food preferences'),
                value: t(
                  `Saknas: ${missingFoodCount} personer`,
                  `Missing: ${missingFoodCount} people`
                ),
                icon: <UtensilsCrossed className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'food'),
                onEmailAll: () => openMissingInfo(ov, !needsCastingAttention, 'food'),
                emailTitle: t('Be om saknad information', 'Ask for missing info'),
              })
            }
            if (!needsCastingAttention && missingReceipts.length > 0) {
              cards.push({
                key: 'travel',
                label: t('Reskvitton', 'Travel receipts'),
                value: t(
                  `Saknas: ${missingReceipts.length}/${travelNeededCount}`,
                  `Missing: ${missingReceipts.length}/${travelNeededCount}`
                ),
                icon: <Car className="h-4 w-4 shrink-0" />,
                onClick: () => goToArtistBooking(ov.eventId, 'travel'),
                onEmailAll: () => openMissingInfo(ov, !needsCastingAttention, 'receipt'),
                emailTitle: t('Be om saknad information', 'Ask for missing info'),
              })
            }
            if (!needsCastingAttention && missingHousingCount > 0) {
              cards.push({
                key: 'accommodation',
                label: t('Boende', 'Accommodation'),
                value: t(
                  `Saknas: ${missingHousingCount}/${accommodationNeededCount}`,
                  `Missing: ${missingHousingCount}/${accommodationNeededCount}`
                ),
                icon: <Hotel className="h-4 w-4 shrink-0" />,
                onClick: () => goToArtistBooking(ov.eventId, 'travel'),
              })
            }
            // Time windows nobody has signed up for (two spots per window, only one needs a
            // name). The email-all button asks door staff who aren't on any slot yet.
            const uncoveredDoorWindows = countUncoveredDoorWindows(ov.doorSlots)
            if (uncoveredDoorWindows > 0) {
              cards.push({
                key: 'door',
                label: t('Dörrpass', 'Door shifts'),
                value: t(
                  `Saknas: ${uncoveredDoorWindows} pass`,
                  `Missing: ${uncoveredDoorWindows} shifts`
                ),
                icon: <DoorOpen className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'info'),
                ...(unplacedDoorStaff(ov).length > 0 && {
                  onEmailAll: () => openMissingInfo(ov, !needsCastingAttention, 'doorshift'),
                  emailTitle: t('Be om saknad information', 'Ask for missing info'),
                }),
              })
            }
            if (missingMusic.length > 0) {
              cards.push({
                key: 'music',
                label: t('Musik', 'Music'),
                value: t(`Saknas: ${missingMusic.length}`, `Missing: ${missingMusic.length}`),
                icon: <Music2 className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'staff'),
              })
            }
            if (missingRoles.length > 0) {
              cards.push({
                key: 'roles',
                label: t('Nyckelroller', 'Key roles'),
                value: t(`Saknas: ${missingRoles.length}`, `Missing: ${missingRoles.length}`),
                icon: <Users className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'staff'),
              })
            }
            if (missingSponsorSlots > 0) {
              cards.push({
                key: 'sponsors',
                label: t('Sponsorer', 'Sponsors'),
                value: t(`Saknas: ${missingSponsorSlots}`, `Missing: ${missingSponsorSlots}`),
                icon: <Gift className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'sponsors'),
              })
            } else if (missingSponsorPrices > 0) {
              cards.push({
                key: 'sponsors',
                label: t('Sponsorer', 'Sponsors'),
                value: t(
                  `Väntar på pris: ${missingSponsorPrices}`,
                  `Awaiting prize: ${missingSponsorPrices}`
                ),
                icon: <Gift className="h-4 w-4 shrink-0" />,
                onClick: () => goToEventPlan(ov.eventId, 'sponsors'),
              })
            }

            return (
              <div key={ov.eventId} className="space-y-2">
                <h2 className="font-decorative text-2xl text-accent text-center break-words">
                  {ov.eventTitle}
                  {draftEvents.some((d) => d.id === ov.eventId) && (
                    <span className="ml-2 align-middle text-xs font-sans px-2 py-0.5 rounded-full border border-amber-500/40 text-amber-400">
                      {t('Utkast', 'Draft')}
                    </span>
                  )}
                </h2>
                <div className="flex flex-wrap justify-center gap-2">
                  {cards.some((c) => c.onEmailAll) && (
                    <button
                      type="button"
                      onClick={() => openMissingInfo(ov, !needsCastingAttention, 'all')}
                      className="flex items-center gap-1.5 py-1.5 px-3 rounded-full border border-accent/30 text-sm text-accent hover:bg-accent/10 transition-colors"
                    >
                      <Mail className="h-4 w-4 shrink-0" />
                      {t('Skicka påminnelse till alla', 'Send reminders to everyone')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDocsTarget(ov)}
                    className="flex items-center gap-1.5 py-1.5 px-3 rounded-full border border-accent/30 text-sm text-accent hover:bg-accent/10 transition-colors"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    {t('Ladda ner dokument', 'Download documents')}
                  </button>
                </div>
                {cards.length === 0 ? (
                  <div className="admin-panel velvet-surface p-3 flex items-center justify-center gap-2 text-sm text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {t('Allt klart!', 'All set!')}
                  </div>
                ) : cards.length >= 6 ? (
                  <div className="space-y-2">
                    {chunk(cards, 4).map((row, i) => (
                      <div key={i} className="flex flex-wrap justify-center gap-2">
                        {row.map(({ key, ...card }) => (
                          <EventHighlightCard key={key} {...card} />
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-center gap-2">
                    {cards.map(({ key, ...card }) => (
                      <EventHighlightCard key={key} {...card} />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {!loading && !noNewApplications && (
        <div className="max-w-5xl mx-auto mt-8 space-y-3">
          <h2 className="font-decorative text-2xl text-accent text-center whitespace-nowrap">
            {t('Nya ansökningar', 'New applications')}
          </h2>

          <div className="admin-panel velvet-surface p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-sm text-foreground/70">
                <Drama className="h-4 w-4 text-accent/60" />
                {t('Casting', 'Casting')}
                <span className="text-xs font-mono px-2 py-0.5 rounded-full border bg-accent/10 border-accent/30 text-accent ml-auto">
                  {newCastingApplications.length}
                </span>
              </div>
              {newCastingApplications.length === 0 ? (
                <p className="text-sm text-foreground/40 italic text-left">
                  {t('Inga nya ännu.', 'None yet.')}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {newCastingApplications.map((row) => (
                    <button
                      type="button"
                      key={row.id}
                      onClick={() => openCastingApplication(row)}
                      title={t('Öppna ansökan', 'Open the application')}
                      className="admin-panel velvet-surface p-2.5 flex w-full items-center gap-2 text-sm text-left cursor-pointer transition-colors hover:border-accent/40"
                    >
                      <span className="flex-1 min-w-0 truncate text-foreground">
                        {row.performer_name}
                      </span>
                      {row.event && (
                        <span className="text-accent italic text-xs shrink-0 truncate max-w-[100px]">
                          {row.event.title}
                        </span>
                      )}
                      <span className="text-foreground/40 text-xs shrink-0">
                        {formatDate(language, row.created_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-accent/10 md:pt-0 md:border-t-0 md:border-l md:pl-4">
              <div className="flex items-center gap-1.5 text-sm text-foreground/70">
                <Users className="h-4 w-4 text-accent/60" />
                {t('Personal & volontärer', 'Staff & volunteers')}
                <span className="text-xs font-mono px-2 py-0.5 rounded-full border bg-accent/10 border-accent/30 text-accent ml-auto">
                  {newStaff.length}
                </span>
              </div>
              {newStaff.length === 0 ? (
                <p className="text-sm text-foreground/40 italic text-left">
                  {t('Inga nya ännu.', 'None yet.')}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {newStaff.map((row) => (
                    <button
                      type="button"
                      key={row.id}
                      onClick={() => openContact('staff', row.name)}
                      title={t('Öppna i kontakter', 'Open in contacts')}
                      className="admin-panel velvet-surface p-2.5 flex w-full items-center gap-2 text-sm text-left cursor-pointer transition-colors hover:border-accent/40"
                    >
                      <span className="flex-1 min-w-0 truncate text-foreground">{row.name}</span>
                      <span className="text-accent italic text-xs shrink-0">
                        {staffRoleLabel(t, row.role)}
                      </span>
                      <span className="text-foreground/40 text-xs shrink-0">
                        {formatDate(language, row.created_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-accent/10 md:pt-0 md:border-t-0 md:border-l md:pl-4">
              <div className="flex items-center gap-1.5 text-sm text-foreground/70">
                <Gift className="h-4 w-4 text-accent/60" />
                {t('Sponsorer', 'Sponsors')}
                <span className="text-xs font-mono px-2 py-0.5 rounded-full border bg-accent/10 border-accent/30 text-accent ml-auto">
                  {newSponsors.length}
                </span>
              </div>
              {newSponsors.length === 0 ? (
                <p className="text-sm text-foreground/40 italic text-left">
                  {t('Inga nya ännu.', 'None yet.')}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {newSponsors.map((row) => (
                    <button
                      type="button"
                      key={row.id}
                      onClick={() => openContact('sponsors', row.name)}
                      title={t('Öppna i kontakter', 'Open in contacts')}
                      className="admin-panel velvet-surface p-2.5 flex w-full items-center gap-2 text-sm text-left cursor-pointer transition-colors hover:border-accent/40"
                    >
                      <span className="flex-1 min-w-0 truncate text-foreground">{row.name}</span>
                      {row.sponsor_type && (
                        <span className="text-accent italic text-xs shrink-0">
                          {sponsorTypeLabel(t, row.sponsor_type)}
                        </span>
                      )}
                      <span className="text-foreground/40 text-xs shrink-0">
                        {formatDate(language, row.created_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && recentFeedback.length > 0 && (
        <div className="max-w-5xl mx-auto mt-8 space-y-3">
          <h2 className="font-decorative text-2xl text-accent text-center whitespace-nowrap">
            {t('Nya omdömen', 'New ratings & reviews')}
          </h2>
          <div className="admin-panel velvet-surface p-4 space-y-1.5">
            {recentFeedback.map((row) => (
              <button
                type="button"
                key={row.id}
                onClick={() => {
                  setSelectedEventId(row.event_id)
                  navigate('/admin/feedback')
                }}
                title={t('Öppna omdömen', 'Open the feedback')}
                className="flex w-full flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1 rounded border border-transparent p-2 text-left text-sm transition-colors hover:border-accent/30 hover:bg-accent/5"
              >
                {row.rating !== null && (
                  <StarRating value={row.rating} size={14} label={`${row.rating}/5`} />
                )}
                <span className="order-last basis-full sm:order-none sm:basis-0 min-w-0 flex-1 truncate text-foreground/90">
                  {row.review ?? (
                    <span className="italic text-foreground/40">
                      {t('Bara betyg', 'Rating only')}
                    </span>
                  )}
                </span>
                {row.events && (
                  <span className="min-w-0 flex-1 sm:flex-none sm:max-w-[120px] truncate text-xs italic text-accent">
                    {row.events.title}
                  </span>
                )}
                <span className="ml-auto shrink-0 text-xs text-foreground/40">
                  {formatDate(language, row.created_at)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!loading && (
        <div className="max-w-5xl mx-auto mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div ref={todoSectionRef} className="space-y-3 scroll-mt-6">
            <h2 className="font-decorative text-2xl text-accent text-center whitespace-nowrap">
              {t('Att göra', 'To-do')}
            </h2>

            {[
              ...upcomingEvents,
              // Past events keep their list until someone archives it — follow-up tasks outlive the date.
              ...archivedEvents.filter((evt) => eventTodos(evt.id).length > 0),
            ].map((evt) => {
              const listTodos = eventTodos(evt.id)
              return (
                <TodoListCard
                  key={evt.id}
                  title={evt.title}
                  todos={listTodos}
                  onAdd={(title, dueDate, details, isRecurring) =>
                    handleAddTodo(listTodos, title, evt.id, dueDate, details, isRecurring)
                  }
                  onEdit={(id, title, dueDate, details, isRecurring) =>
                    handleEditTodo(listTodos, id, title, dueDate, details, isRecurring)
                  }
                  onToggle={handleToggleTodo}
                  onSetDueDate={(id, dueDate) => handleSetTodoDueDate(listTodos, id, dueDate)}
                  onMoveUp={(id) => handleMoveTodo(listTodos, id, -1)}
                  onMoveDown={(id) => handleMoveTodo(listTodos, id, 1)}
                  onDelete={handleDeleteTodo}
                  onClearList={() => handleClearEventTodos(evt.id)}
                />
              )
            })}

            {/* FEEDBACK: tasks made from guest comments on /admin/feedback, as one list with a
                golden divider and the event's name for each event's tasks */}
            {(() => {
              const feedbackTodos = todos.filter((td) => td.source === 'feedback' && td.event_id)
              const feedbackEvents = [...upcomingEvents, ...archivedEvents].filter((evt) =>
                feedbackTodos.some((td) => td.event_id === evt.id)
              )
              // Always there: feedback given in person or in the guestbook is added with its +
              // Moving, editing and re-dating work within the event the task belongs to
              const sameEventTodos = (id: string) => {
                const eventId = feedbackTodos.find((td) => td.id === id)?.event_id
                return feedbackTodos.filter((td) => td.event_id === eventId)
              }
              return (
                <TodoListCard
                  title="Feedback"
                  todos={feedbackTodos}
                  eventChoices={[...upcomingEvents, ...archivedEvents].map((evt) => ({
                    id: evt.id,
                    label: evt.title,
                  }))}
                  onAdd={(title, dueDate, details, isRecurring, eventId) =>
                    eventId
                      ? handleAddFeedbackTodo(eventId, title, dueDate, details, isRecurring)
                      : Promise.resolve()
                  }
                  groups={feedbackEvents.map((evt) => ({
                    key: evt.id,
                    label: evt.title,
                    todos: feedbackTodos.filter((td) => td.event_id === evt.id),
                  }))}
                  onEdit={(id, title, dueDate, details, isRecurring) =>
                    handleEditTodo(sameEventTodos(id), id, title, dueDate, details, isRecurring)
                  }
                  onToggle={handleToggleTodo}
                  onSetDueDate={(id, dueDate) =>
                    handleSetTodoDueDate(sameEventTodos(id), id, dueDate)
                  }
                  onMoveUp={(id) => handleMoveTodo(sameEventTodos(id), id, -1)}
                  onMoveDown={(id) => handleMoveTodo(sameEventTodos(id), id, 1)}
                  onDelete={handleDeleteTodo}
                />
              )
            })()}

            {(() => {
              const orgTodos = todos.filter((td) => !td.event_id)
              return (
                <TodoListCard
                  title={t('Organisationen', 'Organization')}
                  todos={orgTodos}
                  onAdd={(title, dueDate, details, isRecurring) =>
                    handleAddTodo(orgTodos, title, null, dueDate, details, isRecurring)
                  }
                  onEdit={(id, title, dueDate, details, isRecurring) =>
                    handleEditTodo(orgTodos, id, title, dueDate, details, isRecurring)
                  }
                  onToggle={handleToggleTodo}
                  onSetDueDate={(id, dueDate) => handleSetTodoDueDate(orgTodos, id, dueDate)}
                  onMoveUp={(id) => handleMoveTodo(orgTodos, id, -1)}
                  onMoveDown={(id) => handleMoveTodo(orgTodos, id, 1)}
                  onDelete={handleDeleteTodo}
                />
              )
            })()}
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="font-decorative text-2xl text-accent text-center whitespace-nowrap">
                {t('Att skriva ut', 'To print')}
              </h2>
              {upcomingEvents.map((evt) => (
                <ToPrintCard key={evt.id} eventId={evt.id} title={evt.title} />
              ))}
              {/* The show that just was keeps its list, since things may still need printing
                  after it, until someone archives it (same idea as its to-do list) */}
              {pastPrintEvents.map((evt) => (
                <ToPrintCard
                  key={evt.id}
                  eventId={evt.id}
                  title={evt.title}
                  onArchive={() => handleArchivePrintList(evt.id)}
                />
              ))}
              {/* Things to print that belong to no event: always here, all year */}
              <ToPrintCard eventId={null} title={t('Allmänt', 'General')} />
            </div>

            <SiteImagesCard />
          </div>
        </div>
      )}

      {docsTarget && (
        <DownloadDocumentsModal
          eventTitle={docsTarget.eventTitle}
          isDownloading={isDownloadingDocs}
          onClose={() => setDocsTarget(null)}
          onDownload={(ids) => downloadChosenDocuments(docsTarget, ids)}
        />
      )}

      {missingInfoTarget && (
        <MissingInfoModal
          isOpen
          onClose={() => setMissingInfoTarget(null)}
          eventId={missingInfoTarget.eventId}
          eventTitle={missingInfoTarget.eventTitle}
          people={missingInfoTarget.people}
          initialFilter={missingInfoTarget.filter}
          doorPlan={missingInfoTarget.doorPlan}
        />
      )}
    </div>
  )
}
