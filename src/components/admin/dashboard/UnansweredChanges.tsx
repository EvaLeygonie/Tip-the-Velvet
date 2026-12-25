import { useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { unansweredChanges } from '@/lib/bookingTerms'
import type { CastingApplicationWithEvent } from '@/services/applicationService'

interface UnansweredChangesProps {
  applications: CastingApplicationWithEvent[]
  onOpen: (application: CastingApplicationWithEvent) => void
}

// A warning on the dashboard when a booked artist has not answered a change for a week
export const UnansweredChanges = ({ applications, onOpen }: UnansweredChangesProps) => {
  const { t } = useLanguage()
  const [now] = useState(() => Date.now())
  const waiting = unansweredChanges(applications, now)

  if (waiting.length === 0) return null

  return (
    <div role="alert" className="velvet-warning-box text-sm space-y-1 max-w-3xl mx-auto">
      <p className="font-semibold">
        {t('Ändringar som väntar på svar', 'Changes waiting for an answer')}
      </p>
      {waiting.map(({ application, days }) => (
        <button
          key={application.id}
          type="button"
          onClick={() => onOpen(application)}
          className="block mx-auto underline min-h-0"
        >
          {application.performer_name} ({application.event?.title}):{' '}
          {t(`${days} dagar utan svar`, `no answer for ${days} days`)}
        </button>
      ))}
    </div>
  )
}
