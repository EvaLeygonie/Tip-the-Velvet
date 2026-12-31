import { useState } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { describeChanges } from '@/lib/bookingTerms'
import { acceptBookingChange } from '@/services/applicationService'
import type { CastingApplicationPortalData } from '@/types/types'
import { Button } from '@/components/ui/Button'

interface PendingChangeBannerProps {
  application: CastingApplicationPortalData
  onAccepted: () => void
}

// Shown above a booked artist's page while the board waits for them to approve a change. The
// rest of the page keeps working.
export const PendingChangeBanner = ({ application, onAccepted }: PendingChangeBannerProps) => {
  const { t, language } = useLanguage()
  const [saving, setSaving] = useState(false)
  const pending = application.pending_terms
  if (!pending || !application.access_token) return null

  const lines = describeChanges(application, application.acts ?? [], pending, language === 'sv')

  const accept = async () => {
    setSaving(true)
    try {
      await acceptBookingChange(application.id, application.access_token!, pending.requested_at)
      toast.success(t('Tack! Ändringen gäller nu.', 'Thank you! The change now applies.'))
    } catch (err) {
      console.error(err)
      toast.error(
        t('Kunde inte godkänna. Ladda om sidan.', 'Could not accept. Please reload the page.')
      )
    } finally {
      setSaving(false)
      onAccepted()
    }
  }

  return (
    <div className="login-card space-y-4 text-center">
      <h3 className="font-decorative text-xl text-accent">
        {t('Vi vill ändra din bokning', 'We would like to change your booking')}
      </h3>
      <div className="space-y-1 text-sm">
        {lines.map((c) => (
          <p key={c.label}>
            {c.label}: <span className="text-foreground/60 line-through">{c.from}</span>{' '}
            <span className="font-bold text-gold">{c.to}</span>
          </p>
        ))}
      </div>
      <p className="text-xs text-foreground/60">
        {t(
          'Din bokning gäller som tidigare tills du godkänt.',
          'Your booking stays as it is until you accept.'
        )}
      </p>
      <Button variant="gold" type="button" onClick={accept} disabled={saving}>
        {t('Godkänn ändringen', 'Accept the change')}
      </Button>
      <a
        href="mailto:velvet.gbg@gmail.com"
        className="block text-xs text-foreground/70 hover:text-accent"
      >
        {t('Frågor? Mejla oss', 'Questions? Email us')}
      </a>
    </div>
  )
}
