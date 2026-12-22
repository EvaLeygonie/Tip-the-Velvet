import { useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { formatDate } from '@/lib/utils'
import type { StaffHistoryEntry, StaffOutcome } from '@/lib/staffHistory'
import { markStaffDeclined, markStaffInterested } from '@/services/contactsService'

const OUTCOMES: Record<StaffOutcome, { sv: string; eng: string; className: string }> = {
  confirmed: { sv: 'Bekräftad', eng: 'Confirmed', className: 'text-green-400' },
  interested: { sv: 'Intresserad', eng: 'Interested', className: 'text-sky-400' },
  declined: { sv: 'Kunde inte', eng: "Couldn't work", className: 'text-red-400' },
  not_needed: { sv: 'Behövdes inte', eng: 'Not needed', className: 'text-amber-400' },
  waiting: { sv: 'Kontaktad', eng: 'Contacted', className: 'text-violet-400' },
  no_answer: { sv: 'Inget svar', eng: 'No answer', className: 'text-orange-400' },
}

interface StaffHistoryListProps {
  staffId: string
  history: StaffHistoryEntry[]
  onChanged: () => void
}

export const StaffHistoryList = ({ staffId, history, onChanged }: StaffHistoryListProps) => {
  const { t, language } = useLanguage()
  const [isSaving, setIsSaving] = useState(false)

  // Records a reply that came by text, Instagram or in person, also for past events.
  const recordReply = async (
    mark: (eventId: string, staffId: string) => Promise<void>,
    eventId: string
  ) => {
    setIsSaving(true)
    try {
      await mark(eventId, staffId)
      onChanged()
      toast.success(t('Sparat!', 'Saved!'))
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-1">
      {history.length === 0 ? (
        <p className="text-xs text-foreground/40 italic">{t('Inget än.', 'Nothing yet.')}</p>
      ) : (
        <ul className="space-y-1.5">
          {history.map((entry) => (
            <li key={entry.eventId} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="text-foreground/80">{entry.eventTitle}</span>
              <span className={`text-xs font-semibold ${OUTCOMES[entry.outcome].className}`}>
                {t(OUTCOMES[entry.outcome].sv, OUTCOMES[entry.outcome].eng)}
              </span>
              {entry.contactedAt && (
                <span className="text-xs text-foreground/40">
                  {entry.outcome !== 'waiting' && t('kontaktad ', 'contacted ')}
                  {formatDate(language, entry.contactedAt)}
                </span>
              )}
              {(entry.outcome === 'waiting' || entry.outcome === 'no_answer') && (
                <span className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => recordReply(markStaffInterested, entry.eventId)}
                    className="underline text-sky-400/80 hover:text-sky-300"
                  >
                    {t('Svarade ja', 'Said yes')}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => recordReply(markStaffDeclined, entry.eventId)}
                    className="underline text-red-400/80 hover:text-red-300"
                  >
                    {t('Svarade nej', 'Said no')}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
