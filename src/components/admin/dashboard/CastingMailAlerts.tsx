import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '@/contexts/LanguageContext'
import { getCastingMailProblems, type CastingMailProblem } from '@/services/castingNewsService'

// A warning on the dashboard when an automatic casting call email failed or never went out
export const CastingMailAlerts = () => {
  const { t } = useLanguage()
  const [problems, setProblems] = useState<CastingMailProblem[]>([])

  useEffect(() => {
    getCastingMailProblems()
      .then(setProblems)
      .catch((err) => console.error('Could not check the casting emails:', err))
  }, [])

  if (problems.length === 0) return null

  const names = {
    open: t('Casting call öppnar', 'Casting call opens'),
    reminder: t('En vecka kvar', 'One week left'),
    closed: t('Casting call stängt', 'Casting call closed'),
  }

  return (
    <div role="alert" className="velvet-warning-box text-sm space-y-1 max-w-3xl mx-auto">
      <p className="font-semibold">
        {t('Problem med casting-mejlen', 'Problem with the casting emails')}
      </p>
      {problems.map((p) => (
        <p key={`${p.eventTitle}-${p.kind}`}>
          {p.eventTitle}, {names[p.kind]}:{' '}
          {p.error ?? t('har inte skickats som planerat.', 'was not sent as planned.')}
        </p>
      ))}
      <Link to="/admin/marketing" className="underline">
        {t('Öppna Marknadsföring → Mailmallar', 'Open Marketing → Email templates')}
      </Link>
    </div>
  )
}
