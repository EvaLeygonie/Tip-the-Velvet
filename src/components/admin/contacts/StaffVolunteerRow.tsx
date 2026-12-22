import { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Mail,
  CalendarPlus,
  CircleMinus,
  Ban,
  Star,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { LanguageMarker, LanguageToggle } from './LanguageToggle'
import { EntertainerProfileModal } from '@/components/admin/event-plan/EntertainerProfileModal'
import { useLanguage } from '@/contexts/LanguageContext'
import { formatDate } from '@/lib/utils'
import { volunteerShiftLabel } from '@/lib/contactLabels'
import { AddToEventPopover, type PopoverAction, type ToggleAction } from './AddToEventPopover'
import {
  markStaffInterested,
  markStaffDeclined,
  markStaffNotNeeded,
  markStaffContacted,
  clearStaffContacted,
  clearStaffResponseStatus,
  confirmStaffForEvent,
  removeStaffFromEvent,
  getStaffRolesForEvent,
} from '@/services/contactsService'
import type { StaffEventStatus } from '@/services/contactsService'
import type { StaffVolunteers, StaffVolunteerType } from '@/types/types'
import { StaffHistoryList } from './StaffHistoryList'
import { hasUnansweredStreak, type StaffHistoryEntry } from '@/lib/staffHistory'
import { useContactRow } from '@/hooks/useContactRow'
import { ContactRowFooter } from './ContactRowFooter'

// Mirrors CastingApplicationRow.tsx's statusRowClass convention rather than inventing a
// new one — plain border/bg tint, no pill, so it reads at a glance without competing with
// the name badge. Keyed by StaffEventStatus.status only — "contacted" is a separate signal
// shown as its own small icon (see the render below), not a row tint of its own, since it
// can coexist with any of these.
const EVENT_STATUS_ROW_CLASS: Record<string, string> = {
  confirmed: 'border-emerald-500/70 bg-emerald-950/20',
  interested: 'border-sky-500/60 bg-sky-950/10',
  declined: 'border-red-500/60 bg-red-950/10',
  not_needed: 'border-amber-500/60 bg-amber-950/10',
}

interface StaffVolunteerRowProps {
  row: StaffVolunteers
  isNew?: boolean
  roleOptions: { value: StaffVolunteerType; label: string }[]
  onSave: (id: string, patch: Partial<StaffVolunteers>, isNew: boolean) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onEmail: (row: StaffVolunteers) => void
  onCancelNew?: (id: string) => void
  // Status for whichever event Contacts is currently showing (see AdminContacts.tsx) —
  // undefined means this person has no relation to that event at all.
  eventStatus?: StaffEventStatus
  onEventStatusChanged?: () => void
  history?: StaffHistoryEntry[]
  // The event shown in "Status for" (badges), and whether it has already happened.
  statusEventId?: string
  isPastEvent?: boolean
  // The upcoming event that the "add to event" popover acts on.
  actionEventId?: string
  // Bulk-select for "email everyone selected" — omitted entirely for draft/new rows, which
  // aren't saved yet and so have nothing to bulk-email.
  selected?: boolean
  onToggleSelect?: (id: string) => void
}

export const StaffVolunteerRow = ({
  row,
  isNew = false,
  roleOptions,
  onSave,
  onDelete,
  onEmail,
  onCancelNew,
  eventStatus,
  onEventStatusChanged,
  history = [],
  statusEventId,
  isPastEvent = false,
  actionEventId,
  selected,
  onToggleSelect,
}: StaffVolunteerRowProps) => {
  const { t, language } = useLanguage()
  const [showEventPopover, setShowEventPopover] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [profileEventId, setProfileEventId] = useState<string | null>(null)
  const [draft, setDraft] = useState({
    name: row.name,
    email: row.email ?? '',
    phone: row.phone ?? '',
    role: row.role,
    role_details: row.role_details ?? '',
    link: row.link ?? '',
    fee: row.fee != null ? String(row.fee) : '',
    worked_with: row.worked_with ?? false,
    language: row.language,
    is_favourite: row.is_favourite ?? false,
    board_note: row.board_note ?? '',
  })
  // False until docs/staff-star-and-note.sql has been run, so saving never names a missing column.
  const hasNoteColumns = 'board_note' in row

  const { isExpanded, toggle, isSaving, rootRef, save, remove } = useContactRow({
    id: row.id,
    name: row.name,
    isNew,
    onSave,
    onDelete,
    linkedDeleteMessage: {
      sv: 'Kan inte radera — kontakten är kopplad till ett event.',
      eng: "Can't delete — this contact is still linked to an event.",
    },
    saveErrorMessage: (err) =>
      err.code === '23505' || err.message?.includes('unique_volunteer_role')
        ? t(
            'Det finns redan en volontär med denna e-post och roll.',
            'A volunteer with this email and role already exists.'
          )
        : null,
  })

  const handleSave = () =>
    save(() => {
      if (!draft.name.trim()) {
        toast.error(t('Namn krävs.', 'Name is required.'))
        return null
      }
      return {
        name: draft.name.trim(),
        email: draft.email.trim() || null,
        phone: draft.phone.trim() || null,
        role: draft.role,
        role_details: draft.role_details.trim() || null,
        link: draft.link.trim() || null,
        fee: draft.fee === '' ? null : Number(draft.fee),
        worked_with: draft.worked_with,
        language: draft.language,
        ...(hasNoteColumns && {
          is_favourite: draft.is_favourite,
          board_note: draft.board_note.trim() || null,
        }),
      }
    })

  const status = eventStatus?.status
  // A past event's markings are shown but don't steer the buttons, which act on upcoming events.
  const actionStatus = isPastEvent ? undefined : status
  const actionContactedAt = isPastEvent ? null : eventStatus?.contactedAt
  const outcome = history.find((h) => h.eventId === statusEventId)?.outcome
  const rowStatusClass = status ? (EVENT_STATUS_ROW_CLASS[status] ?? '') : ''

  // Which actions make sense depends on where this person already stands for the event —
  // e.g. once confirmed, "Mark interested" again would be a no-op. "Confirm" itself is
  // always offered though, confirmed or not: it now supports adding a second (or third)
  // role to the same event, not just the first one (see AddToEventPopover's
  // needsRoleSelection), so it stays useful past the initial confirmation.
  //
  // Per feedback (2026-09-02): the popover had grown to 5 stacked, differently-colored
  // buttons and felt crowded. Redesigned around two real decisions staying as buttons
  // (Interested, Confirm) with the three secondary, freely-combinable flags (contacted/
  // not needed/can't work) demoted to a row of small self-toggling icons underneath —
  // clicking an active icon undoes it, so there's no separate "remove" button needed for
  // any of the three. The one remaining gap is undoing "interested" itself, which has no
  // icon of its own — that's the lone plain-text link at the bottom.
  const markInterested: PopoverAction = {
    label: t('Markera intresserad', 'Mark interested'),
    variant: 'positive',
    successMessage: t('Markerad som intresserad!', 'Marked as interested!'),
    onClick: (eventId) => markStaffInterested(eventId, row.id),
  }
  const confirm: PopoverAction = {
    label: t('Tilldela roll', 'Assign role'),
    variant: 'positive',
    successMessage: t('Bekräftad för eventet!', 'Confirmed for the event!'),
    onClick: (eventId, selection) => {
      const role = selection?.role ?? row.role
      const roleDetails = selection?.roleDetails ?? row.role_details
      const shift = selection?.shift ?? null
      return confirmStaffForEvent(eventId, row.id, row.name, role, roleDetails, shift).then(() => {
        // An entertainer also gets a public profile — open it straight away (skippable).
        if (role === 'entertainment') setProfileEventId(eventId)
      })
    },
    needsRoleSelection: {
      roleOptions,
      defaultRole: row.role,
      defaultRoleDetails: row.role_details,
      fetchExisting: async (eventId) => {
        const roles = await getStaffRolesForEvent(eventId, row.id)
        return roles.map((r) => ({
          role: r.role,
          roleLabel: roleOptions.find((o) => o.value === r.role)?.label ?? r.role,
          roleDetails: r.roleDetails,
          shift: r.shift,
          shiftLabel: r.shift ? volunteerShiftLabel(t, r.shift) : null,
        }))
      },
      onRemoveExisting: (eventId, role, shift) =>
        removeStaffFromEvent(eventId, row.id, role, shift),
    },
  }
  // "Remove from event" means the whole relationship, not one role — removes every role
  // (and every volunteer shift) this person holds for the event, not just row.role (their
  // own default role from the contacts table, which could easily differ from what they were
  // actually confirmed as here once multi-role support exists).
  const removeFromEvent: PopoverAction = {
    label: t('Ta bort från event', 'Remove from event'),
    variant: 'negative',
    successMessage: t('Borttagen från eventet.', 'Removed from the event.'),
    onClick: (eventId) => removeStaffFromEvent(eventId, row.id),
  }
  // Downgrading from confirmed has to both leave the confirmed roster and record the
  // interest — confirmed always wins over interested in the status map (see
  // getStaffEventStatuses), so marking interested alone wouldn't visibly change anything.
  // Same "every role" reasoning as removeFromEvent above.
  const downgradeToInterested: PopoverAction = {
    ...markInterested,
    onClick: async (eventId) => {
      await removeStaffFromEvent(eventId, row.id)
      await markStaffInterested(eventId, row.id)
    },
  }

  const buildActions = (): PopoverAction[] => {
    // Per feedback: a can't-work/not-needed mark is informational, never a lock — Confirm
    // stays available from every status in case plans change.
    if (actionStatus === 'confirmed') return [confirm, downgradeToInterested, removeFromEvent]
    return [markInterested, confirm]
  }

  const buildToggleActions = (): ToggleAction[] => {
    if (actionStatus === 'confirmed') return []
    const contacted = !!actionContactedAt
    return [
      {
        icon: Mail,
        label: contacted
          ? t('Kontaktad — klicka för att ta bort', 'Contacted — click to remove')
          : t('Markera kontaktad', 'Mark as contacted'),
        isActive: contacted,
        activeClassName: 'border-violet-400/50 text-violet-300 bg-violet-500/10',
        successMessage: contacted
          ? t('Kontakt-markering borttagen.', 'Contacted marking removed.')
          : t('Markerad som kontaktad!', 'Marked as contacted!'),
        onClick: (eventId) =>
          contacted ? clearStaffContacted(eventId, row.id) : markStaffContacted(eventId, row.id),
      },
      {
        icon: CircleMinus,
        label:
          actionStatus === 'not_needed'
            ? t('Inte aktuell — klicka för att ta bort', 'Not needed — click to remove')
            : t('Inte aktuell', 'Not needed'),
        isActive: actionStatus === 'not_needed',
        activeClassName: 'border-amber-400/50 text-amber-300 bg-amber-500/10',
        successMessage:
          actionStatus === 'not_needed'
            ? t('Markering borttagen.', 'Marking removed.')
            : t('Markerad som inte aktuell.', 'Marked as not needed.'),
        onClick: (eventId) =>
          actionStatus === 'not_needed'
            ? clearStaffResponseStatus(eventId, row.id)
            : markStaffNotNeeded(eventId, row.id),
      },
      {
        icon: Ban,
        label:
          actionStatus === 'declined'
            ? t('Kan inte jobba — klicka för att ta bort', "Can't work — click to remove")
            : t('Kan inte jobba', "Can't work"),
        isActive: actionStatus === 'declined',
        activeClassName: 'border-red-400/50 text-red-300 bg-red-500/10',
        successMessage:
          actionStatus === 'declined'
            ? t('Markering borttagen.', 'Marking removed.')
            : t('Markerad som kan inte jobba.', "Marked as can't work."),
        onClick: (eventId) =>
          actionStatus === 'declined'
            ? clearStaffResponseStatus(eventId, row.id)
            : markStaffDeclined(eventId, row.id),
      },
    ]
  }

  // The one status without a self-toggling icon — everything else undoes via its own icon.
  const buildClearAction = (): PopoverAction | undefined => {
    if (actionStatus !== 'interested') return undefined
    return {
      label: t('Ta bort markering', 'Remove marking'),
      variant: 'negative',
      successMessage: t('Markering borttagen.', 'Marking removed.'),
      onClick: (eventId) => clearStaffResponseStatus(eventId, row.id),
    }
  }

  return (
    <div
      ref={rootRef}
      className={`admin-panel velvet-surface transition-all duration-300 overflow-hidden cursor-pointer ${rowStatusClass}`}
      style={{ padding: 0 }}
      onClick={toggle}
    >
      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left">
        <div className="grid grid-cols-12 gap-4 items-center flex-1 min-w-0">
          <div className="col-span-12 sm:col-span-4 flex items-center gap-3 min-w-0">
            {onToggleSelect && (
              <input
                type="checkbox"
                checked={Boolean(selected)}
                disabled={!row.email}
                onClick={(e) => e.stopPropagation()}
                onChange={() => onToggleSelect(row.id)}
                title={!row.email ? t('Ingen e-post', 'No email') : undefined}
                className="accent-accent shrink-0 h-4 w-4"
              />
            )}
            <div className="text-accent/50 shrink-0">
              {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </div>
            <div className="truncate">
              <div className="font-decorative text-base text-foreground tracking-wide truncate flex items-center gap-1.5">
                <span className="truncate">{row.name || t('(Namnlös)', '(Unnamed)')}</span>
                {row.is_favourite && (
                  <span
                    title={t('Toppen att jobba med', 'Great to work with')}
                    className="shrink-0"
                  >
                    <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                  </span>
                )}
                {outcome === 'no_answer' && (
                  <span className="shrink-0 not-italic font-body font-semibold text-[10px] text-orange-400">
                    {t('Inget svar', 'No answer')}
                  </span>
                )}
                {status === 'confirmed' && (
                  <span className="shrink-0 not-italic font-body font-semibold text-[10px] text-green-400">
                    {t('Bekräftad', 'Confirmed')}
                  </span>
                )}
                {status === 'interested' && (
                  <span className="shrink-0 not-italic font-body font-semibold text-[10px] text-sky-400">
                    {t('Intresserad', 'Interested')}
                  </span>
                )}
                {status === 'declined' && (
                  <span className="shrink-0 not-italic font-body font-semibold text-[10px] text-red-400">
                    {t('Kan inte jobba', "Can't work")}
                  </span>
                )}
                {status === 'not_needed' && (
                  <span className="shrink-0 not-italic font-body font-semibold text-[10px] text-amber-400">
                    {t('Inte aktuell', 'Not needed')}
                  </span>
                )}
                {eventStatus?.contactedAt && (
                  <span
                    title={t(
                      `Kontaktad ${formatDate(language, eventStatus.contactedAt)}`,
                      `Contacted ${formatDate(language, eventStatus.contactedAt)}`
                    )}
                    className="shrink-0 text-violet-400"
                  >
                    <Mail className="h-3 w-3" />
                  </span>
                )}
              </div>
              {row.role_details && (
                <div className="text-accent italic text-xs font-heading truncate">
                  {row.role_details}
                </div>
              )}
            </div>
          </div>

          <div className="col-span-6 sm:col-span-3 text-sm text-foreground/60 font-body truncate">
            <span className="block uppercase tracking-wider text-[10px] text-accent/50 font-semibold mb-0.5">
              {t('E-post', 'Email')}
            </span>
            <span className="truncate block">{row.email || '—'}</span>
          </div>

          <div className="col-span-6 sm:col-span-2 text-sm text-foreground/60 font-body truncate">
            <span className="block uppercase tracking-wider text-[10px] text-accent/50 font-semibold mb-0.5">
              {t('Telefon', 'Phone')}
            </span>
            <span className="truncate block">{row.phone || '—'}</span>
          </div>

          <div className="col-span-6 sm:col-span-2 text-sm text-foreground/60 font-body">
            <span className="block uppercase tracking-wider text-[10px] text-accent/50 font-semibold mb-0.5">
              {t('Arvode', 'Fee')}
            </span>
            <span className="block">{row.fee != null ? `${row.fee} SEK` : '—'}</span>
          </div>

          <div className="col-span-6 sm:col-span-1 text-sm flex items-center gap-1.5">
            {hasUnansweredStreak(history) && (
              <span
                title={t(
                  'Har inte svarat de tre senaste gångerna',
                  'Has not answered the last three times'
                )}
              >
                <TriangleAlert className="h-4 w-4 text-yellow-400" />
              </span>
            )}
            {row.worked_with && (
              <span
                title={t('Har jobbat med oss förut', 'Has worked with us before')}
                className="text-green-400"
              >
                ✓
              </span>
            )}
          </div>
        </div>

        <div
          className="flex items-center gap-2 shrink-0 self-end sm:self-center"
          onClick={(e) => e.stopPropagation()}
        >
          <LanguageMarker language={row.language} />
          <button
            onClick={() => row.email && onEmail(row)}
            disabled={!row.email}
            className={`p-2 border rounded-md transition-colors shrink-0 ${
              !row.email
                ? 'opacity-0 pointer-events-none'
                : eventStatus?.contactedAt
                  ? 'bg-violet-500/10 border-violet-500/30 text-violet-300 hover:bg-violet-500 hover:text-black'
                  : 'bg-accent/10 border-accent/20 text-accent hover:bg-accent hover:text-black'
            }`}
            title={
              row.email
                ? eventStatus?.contactedAt
                  ? t(
                      'Redan kontaktad för eventet — skicka igen?',
                      'Already contacted for this event — send again?'
                    )
                  : t('Skicka mail', 'Send email')
                : undefined
            }
          >
            <Mail className="h-4 w-4" />
          </button>
          {!isNew && (
            <>
              <button
                onClick={() => setShowEventPopover(true)}
                className="p-2 border rounded-md transition-colors shrink-0 bg-accent/10 border-accent/20 text-accent hover:bg-accent hover:text-black"
                title={t('Lägg till i event', 'Add to event')}
              >
                <CalendarPlus className="h-4 w-4" />
              </button>
              {showEventPopover && (
                <AddToEventPopover
                  eventId={actionEventId}
                  onClose={() => setShowEventPopover(false)}
                  actions={buildActions()}
                  toggleActions={buildToggleActions()}
                  clearAction={buildClearAction()}
                  onChanged={onEventStatusChanged}
                />
              )}
            </>
          )}
        </div>
      </div>

      {isExpanded && (
        <div
          className="border-t border-accent/10 bg-black/20 p-6 space-y-4 text-left cursor-default"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Namn', 'Name')}</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="velvet-input"
              />
            </div>
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Roll', 'Role')}</label>
              <select
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value as StaffVolunteerType })}
                className="velvet-select"
              >
                {roleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="form-label-gold block">{t('E-post', 'Email')}</label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="velvet-input"
              />
            </div>
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Telefon', 'Phone')}</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="velvet-input"
              />
            </div>
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Länk', 'Link')}</label>
              <input
                type="text"
                value={draft.link}
                onChange={(e) => setDraft({ ...draft, link: e.target.value })}
                className="velvet-input"
              />
            </div>
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Arvode (SEK)', 'Fee (SEK)')}</label>
              <input
                type="number"
                value={draft.fee}
                onChange={(e) => setDraft({ ...draft, fee: e.target.value })}
                className="velvet-input"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="form-label-gold block">{t('Rolldetaljer', 'Role details')}</label>
              <textarea
                value={draft.role_details}
                onChange={(e) => setDraft({ ...draft, role_details: e.target.value })}
                className="velvet-textarea h-20 resize-none"
              />
            </div>
          </div>

          {hasNoteColumns && (
            <div className="space-y-1">
              <label className="form-label-gold block">
                {t('Styrelsens anteckning', 'Board note')}
              </label>
              <textarea
                value={draft.board_note}
                onChange={(e) => setDraft({ ...draft, board_note: e.target.value })}
                className="velvet-textarea h-20 resize-none"
              />
            </div>
          )}

          {/* Equal outer columns keep the checkboxes in the true middle of the row */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-3">
            <div className="sm:justify-self-start">
              {!isNew && (
                <button
                  type="button"
                  onClick={() => setShowHistory((open) => !open)}
                  aria-expanded={showHistory}
                  className="form-label-gold flex items-center gap-1 hover:text-accent"
                >
                  {t('Historik', 'History')}
                  {showHistory ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm text-foreground/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.worked_with}
                  onChange={(e) => setDraft({ ...draft, worked_with: e.target.checked })}
                  className="h-4 w-4 accent-accent"
                />
                {t('Har jobbat med oss förut', 'Has worked with us before')}
              </label>
              {hasNoteColumns && (
                <label className="flex items-center gap-2 text-sm text-foreground/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.is_favourite}
                    onChange={(e) => setDraft({ ...draft, is_favourite: e.target.checked })}
                    className="h-4 w-4 accent-accent"
                  />
                  {t('Toppen att jobba med', 'Great to work with')}
                </label>
              )}
              {!row.agreed_to_terms && (
                <span className="text-xs text-foreground/40">
                  — {t('Inget samtycke registrerat', 'No consent on record')}
                </span>
              )}
            </div>
            <div className="sm:justify-self-end">
              <LanguageToggle
                value={draft.language}
                onChange={(language) => setDraft({ ...draft, language })}
              />
            </div>
          </div>

          {showHistory && (
            <StaffHistoryList
              staffId={row.id}
              history={history}
              onChanged={() => onEventStatusChanged?.()}
            />
          )}

          <ContactRowFooter
            isNew={isNew}
            isSaving={isSaving}
            onSave={handleSave}
            onDelete={remove}
            onCancelNew={onCancelNew ? () => onCancelNew(row.id) : undefined}
          />
        </div>
      )}
      {profileEventId && (
        <EntertainerProfileModal
          eventId={profileEventId}
          staffId={row.id}
          staffName={row.name}
          onClose={() => setProfileEventId(null)}
        />
      )}
    </div>
  )
}
