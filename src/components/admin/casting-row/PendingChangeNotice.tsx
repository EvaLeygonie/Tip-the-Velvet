import { useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import type { TermsChange } from '@/lib/bookingTerms'

interface PendingChangeNoticeProps {
  since: string
  lines: TermsChange[]
  busy: boolean
  onEmail: () => void
  onAgreed: () => void
  onWithdraw: () => void
}

const button =
  'text-[11px] py-1 px-3 rounded-lg border border-amber-500/40 hover:bg-amber-500/10 min-h-0'

// A change to a booking that the artist has not answered yet.
export const PendingChangeNotice = ({
  since,
  lines,
  busy,
  onEmail,
  onAgreed,
  onWithdraw,
}: PendingChangeNoticeProps) => {
  const { t } = useLanguage()
  const [now] = useState(() => Date.now())
  const days = Math.max(0, Math.floor((now - new Date(since).getTime()) / 86_400_000))
  return (
    <div className="p-3 rounded border text-xs space-y-2 bg-amber-500/10 border-amber-500/30 text-amber-400">
      <span className="font-bold uppercase tracking-wider block">
        {t(`Ändring väntar på svar · ${days} dagar`, `Change waiting for approval · ${days} days`)}
      </span>
      {lines.map((c) => (
        <div key={c.label} className="text-foreground/80">
          {c.label}: {c.from} → <span className="font-bold">{c.to}</span>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy} onClick={onEmail}>
          {t('Mejla artisten', 'Email the artist')}
        </button>
        <button type="button" className={button} disabled={busy} onClick={onAgreed}>
          {t('Markera som överenskommen', 'Mark as agreed')}
        </button>
        <button type="button" className={button} disabled={busy} onClick={onWithdraw}>
          {t('Ta tillbaka', 'Withdraw')}
        </button>
      </div>
    </div>
  )
}
