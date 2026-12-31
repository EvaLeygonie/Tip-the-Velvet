import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Loader2, Crown, Mail, Phone, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { volunteerShiftLabel } from '@/lib/contactLabels'
import {
  updateEventStaffRoleDetails,
  updateEventStaffShift,
  updateEventStaffFee,
  setStaffInCharge,
  confirmStaffForEvent,
  removeStaffFromEvent,
} from '@/services/contactsService'
import { VOLUNTEER_SHIFT_ORDER } from './constants'
import type { AdminEventStaffRow } from '@/services/eventService'
import type { VolunteerShift } from '@/types/types'
import { useConfirm } from '@/contexts/ConfirmContext'
import { EntertainerProfileModal } from './EntertainerProfileModal'
import { Button } from '@/components/ui/Button'
import { TextInput, TextArea } from '@/components/ui/Field'

interface EventStaffRowProps {
  row: AdminEventStaffRow
  eventId: string
  onRemoved: (id: string) => void
  onUpdated: (id: string, patch: Partial<AdminEventStaffRow>) => void
  // Volunteers only: this person's other volunteer rows at the same event, and a refetch for
  // after a shift is added/removed (the row set changes, so a local patch isn't enough).
  siblingShifts?: AdminEventStaffRow[]
  onShiftsChanged?: () => Promise<void> | void
}

// Event Planning's operational view of one confirmed assignment — editing the logistics
// note and removing them from this event. Everything else about the contact (name/email/
// which roles they hold) is still only editable via Contacts.
export const EventStaffRow = ({
  row,
  eventId,
  onRemoved,
  onUpdated,
  siblingShifts = [],
  onShiftsChanged,
}: EventStaffRowProps) => {
  const { t } = useLanguage()
  const confirm = useConfirm()
  const [isExpanded, setIsExpanded] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isTogglingInCharge, setIsTogglingInCharge] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [togglingShift, setTogglingShift] = useState<VolunteerShift | null>(null)
  const isVolunteer = row.role === 'volunteer'
  // Pre-show entertainers also carry a public profile (photo, text, links) — see
  // EntertainerProfileModal. Flagged here while it's still empty.
  const isEntertainer = row.role === 'entertainment'
  const hasProfile = Boolean(row.display_name || row.bio_sv || row.bio_eng || row.image_id)
  // Unpaid by definition, so volunteers never get a fee field at all — everyone else
  // (including stage kittens, who stay in their own column above but are paid the same as
  // any other non-volunteer role) does. Falls back to the person's usual rate
  // (staff.fee) until this event's own fee is actually saved. Direct feedback 2026-10-07.
  const resolvedFee = row.fee ?? row.staff.fee
  const [draft, setDraft] = useState({
    role_details: row.role_details ?? '',
    fee: resolvedFee !== null ? String(resolvedFee) : '',
  })

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const patch = {
        role_details: draft.role_details.trim() || null,
        fee: isVolunteer ? row.fee : draft.fee.trim() === '' ? null : Number(draft.fee),
      }
      await Promise.all([
        updateEventStaffRoleDetails(row.id, patch.role_details),
        ...(isVolunteer ? [] : [updateEventStaffFee(row.id, patch.fee)]),
      ])
      onUpdated(row.id, patch)
      toast.success(t('Sparat!', 'Saved!'))
      setIsExpanded(false)
    } catch (err) {
      toast.error(t('Kunde inte spara.', 'Could not save.'))
      console.error(err)
    } finally {
      setIsSaving(false)
    }
  }

  // A plain toggle, not a form field — fires immediately, no expand-then-save step, since
  // this is meant to be a lightweight marker the board can flip in passing.
  const handleToggleInCharge = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setIsTogglingInCharge(true)
    try {
      const next = !row.in_charge
      await setStaffInCharge(row.id, next)
      onUpdated(row.id, { in_charge: next })
    } catch (err) {
      toast.error(t('Kunde inte spara.', 'Could not save.'))
      console.error(err)
    } finally {
      setIsTogglingInCharge(false)
    }
  }

  // Shift badges: gold = this person holds that shift. Each shift is its own roster row, so
  // selecting adds one (or fills in this row if it has no shift yet) and deselecting drops it
  // — except the person's last remaining shift, which is just cleared so they stay on the event.
  const handleToggleShift = async (shift: VolunteerShift, active: boolean) => {
    setTogglingShift(shift)
    try {
      if (!active) {
        if (row.shift === null) await updateEventStaffShift(row.id, shift)
        else
          await confirmStaffForEvent(
            eventId,
            row.staff.id,
            row.staff.name,
            'volunteer',
            null,
            shift
          )
      } else if (row.shift === shift && siblingShifts.length === 0) {
        await updateEventStaffShift(row.id, null)
      } else {
        await removeStaffFromEvent(eventId, row.staff.id, 'volunteer', shift)
      }
      await onShiftsChanged?.()
    } catch (err) {
      toast.error(t('Kunde inte spara.', 'Could not save.'))
      console.error(err)
    } finally {
      setTogglingShift(null)
    }
  }

  const handleRemove = async () => {
    const confirmed = await confirm({
      message: t(
        `Ta bort ${row.staff.name} från eventet?`,
        `Remove ${row.staff.name} from the event?`
      ),
      destructive: true,
    })
    if (!confirmed) return
    try {
      await removeStaffFromEvent(eventId, row.staff.id, row.role, row.shift)
      onRemoved(row.id)
      toast.success(t('Borttagen från eventet.', 'Removed from the event.'))
    } catch (err) {
      toast.error(t('Kunde inte ta bort.', 'Could not remove.'))
      console.error(err)
    }
  }

  return (
    <div
      className="admin-panel velvet-surface transition-all duration-300 overflow-hidden cursor-pointer"
      style={{ padding: 0 }}
      onClick={() => setIsExpanded(!isExpanded)}
    >
      <div className="p-3 flex items-center gap-3">
        <div className="text-accent/50 shrink-0">
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
        <span className="font-decorative text-sm text-foreground flex-1 min-w-0 truncate">
          {row.staff.name}
        </span>
        {isVolunteer && row.staff.worked_with && (
          <span
            title={t('Har jobbat med oss förut', 'Has worked with us before')}
            className="text-green-400 shrink-0"
          >
            ✓
          </span>
        )}
        {isVolunteer && (
          <button
            type="button"
            onClick={handleToggleInCharge}
            disabled={isTogglingInCharge}
            title={t('Ansvarig för passet', 'In charge of this shift')}
            className={`shrink-0 transition-colors ${
              row.in_charge ? 'text-accent' : 'text-foreground/20 hover:text-foreground/50'
            }`}
          >
            <Crown className="h-4 w-4" fill={row.in_charge ? 'currentColor' : 'none'} />
          </button>
        )}
        {isEntertainer && (
          <span
            className={`shrink-0 text-[10px] font-body font-semibold rounded-full px-1.5 py-0.5 border ${
              !hasProfile
                ? 'text-amber-400/80 border-amber-400/30'
                : row.is_revealed
                  ? 'text-green-400 border-green-400/30'
                  : 'text-foreground/50 border-accent/20'
            }`}
          >
            {!hasProfile
              ? t('Ingen profil', 'No profile')
              : row.is_revealed
                ? t('Avslöjad', 'Revealed')
                : t('Profil klar', 'Profile ready')}
          </span>
        )}
        {row.role_details && !isExpanded && (
          <span className="text-xs text-foreground/50 italic truncate shrink-0 max-w-[220px] hidden sm:block">
            {row.role_details}
          </span>
        )}
        {/* Rightmost, and only when there's an actual number to show — no badge at all for
            a role with neither an event-specific fee nor a profile default, rather than an
            empty "—" pill. Direct feedback 2026-10-07. */}
        {!isVolunteer && resolvedFee !== null && (
          <span
            title={
              row.fee !== null
                ? undefined
                : t(
                    'Standardarvode från profilen — inget satt för just detta event än',
                    'Default fee from their profile — nothing set for this event yet'
                  )
            }
            className={`shrink-0 min-w-[60px] text-center text-xs font-mono px-2 py-0.5 rounded-full border ${
              row.fee !== null
                ? 'text-accent border-accent/40 bg-accent/10'
                : 'text-amber-400 border-amber-500/30 bg-amber-500/10 italic'
            }`}
          >
            {resolvedFee} kr
          </span>
        )}
      </div>

      {isExpanded && (
        <div
          className="border-t border-accent/10 bg-black/20 p-4 space-y-3 cursor-default"
          onClick={(e) => e.stopPropagation()}
        >
          {isVolunteer && onShiftsChanged && (
            <div className="space-y-1">
              <label className="form-label-gold block">{t('Pass', 'Shifts')}</label>
              <div className="flex flex-wrap gap-2">
                {VOLUNTEER_SHIFT_ORDER.map((shift) => {
                  const active = row.shift === shift || siblingShifts.some((r) => r.shift === shift)
                  return (
                    <button
                      key={shift}
                      type="button"
                      disabled={togglingShift !== null}
                      onClick={() => handleToggleShift(shift, active)}
                      className={`text-xs px-3 py-1 rounded-full border transition-colors disabled:opacity-50 ${
                        active
                          ? 'bg-accent text-black border-accent'
                          : 'border-accent/30 text-accent hover:bg-accent/10'
                      }`}
                    >
                      {togglingShift === shift && (
                        <Loader2 className="h-3 w-3 animate-spin inline mr-1" />
                      )}
                      {volunteerShiftLabel(t, shift)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {(!isVolunteer || isEntertainer) && (
            <div className="flex items-end gap-3">
              {!isVolunteer && (
                <div className="space-y-1 flex-1 min-w-0">
                  <label className="form-label-gold block">
                    {t('Arvode för detta event (kr)', 'Fee for this event (kr)')}
                  </label>
                  <TextInput
                    size="sm"
                    type="number"
                    value={draft.fee}
                    onChange={(e) => setDraft({ ...draft, fee: e.target.value })}
                    placeholder={t('Inget arvode', 'No fee')}
                    className="px-2"
                  />
                </div>
              )}
              {isEntertainer && (
                <button
                  type="button"
                  onClick={() => setShowProfile(true)}
                  className="h-9 shrink-0 text-xs px-3 border border-accent/20 rounded text-accent hover:bg-accent hover:text-black transition-colors"
                >
                  {t(
                    'Offentlig profil (bild, text, länkar)',
                    'Public profile (photo, text, links)'
                  )}
                </button>
              )}
            </div>
          )}
          <div className="space-y-1">
            <label className="form-label-gold block">{t('Anteckning', 'Note')}</label>
            <TextArea
              size="sm"
              value={draft.role_details}
              onChange={(e) => setDraft({ ...draft, role_details: e.target.value })}
              className="min-h-[70px] resize-y"
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
            <Link
              to="/admin/contacts"
              state={{ tab: 'staff', search: row.staff.name }}
              title={t('Öppna i Kontakter', 'Open in Contacts')}
              aria-label={t('Öppna i Kontakter', 'Open in Contacts')}
              className="flex items-center text-accent hover:text-accent/70"
            >
              <UserRound className="h-4 w-4" />
            </Link>
            {row.staff.email && (
              <a
                href={`mailto:${row.staff.email}`}
                className="flex items-center gap-1.5 text-accent hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {row.staff.email}
              </a>
            )}
            {row.staff.phone && (
              <a
                href={`tel:${row.staff.phone.replace(/\s+/g, '')}`}
                className="flex items-center gap-1.5 text-accent hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {row.staff.phone}
              </a>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-accent/10">
            <Button
              variant="red"
              type="button"
              onClick={handleRemove}
              className="text-xs py-2 px-4"
            >
              {t('Ta bort från event', 'Remove from event')}
            </Button>
            <Button
              variant="gold"
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="text-xs py-2 px-4 flex items-center gap-1.5"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('Spara', 'Save')}
            </Button>
          </div>
        </div>
      )}
      {showProfile && (
        <EntertainerProfileModal
          eventId={eventId}
          staffId={row.staff.id}
          staffName={row.staff.name}
          onClose={() => setShowProfile(false)}
          onSaved={(patch) => onUpdated(row.id, patch)}
        />
      )}
    </div>
  )
}
