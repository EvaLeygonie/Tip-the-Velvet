import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/Button'

export const ShowMoreButton = ({
  remaining,
  onClick,
}: {
  remaining: number
  onClick: () => void
}) => {
  const { t } = useLanguage()
  if (remaining <= 0) return null

  return (
    <div className="flex justify-center mt-6">
      <Button variant="outline" type="button" onClick={onClick}>
        {t('Visa fler', 'Show more')} ({remaining})
      </Button>
    </div>
  )
}
