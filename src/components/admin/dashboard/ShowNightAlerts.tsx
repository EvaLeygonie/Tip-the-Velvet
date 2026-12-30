import { useEffect, useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { missingDoorCodes, type ShowNightEvent } from '@/lib/showNight'
import { todayIso } from '@/lib/castingStatus'
import { getShowNightEvents } from '@/services/showNightService'

interface ShowNightAlertsProps {
  onOpen: (eventId: string, tab: 'info') => void
}

// Dashboard warning close to a show that has no entry code yet.
export const ShowNightAlerts = ({ onOpen }: ShowNightAlertsProps) => {
  const { t } = useLanguage()
  const [events, setEvents] = useState<ShowNightEvent[]>([])

  useEffect(() => {
    const today = todayIso()
    getShowNightEvents(today)
      .then((rows) => setEvents(missingDoorCodes(rows, today)))
      .catch((err) => console.error('Could not check the entry codes:', err))
  }, [])

  if (events.length === 0) return null

  return (
    <div role="alert" className="velvet-warning-box text-sm space-y-1 max-w-3xl mx-auto">
      {events.map((event) => (
        <button
          key={event.id}
          type="button"
          onClick={() => onOpen(event.id, 'info')}
          className="block mx-auto underline min-h-0"
        >
          {t(`${event.title}: portkoden saknas`, `${event.title}: the entry code is missing`)}
        </button>
      ))}
    </div>
  )
}
