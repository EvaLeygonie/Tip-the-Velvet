import { Loader2 } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/Button'

interface ContactRowFooterProps {
  isNew?: boolean
  isSaving: boolean
  onSave: () => void
  onDelete: () => void
  onCancelNew?: () => void
}

// Delete on the left; Cancel (new rows only) and Save on the right — same in every Contacts row.
export const ContactRowFooter = ({
  isNew = false,
  isSaving,
  onSave,
  onDelete,
  onCancelNew,
}: ContactRowFooterProps) => {
  const { t } = useLanguage()
  return (
    <div className="flex items-center justify-between gap-3 pt-2 border-t border-accent/10">
      {!isNew ? (
        <Button variant="red" type="button" onClick={onDelete} className="text-xs py-2 px-4">
          {t('Radera', 'Delete')}
        </Button>
      ) : (
        <div />
      )}
      <div className="flex items-center gap-2">
        {isNew && onCancelNew && (
          <Button variant="secondary" type="button" onClick={onCancelNew}>
            {t('Avbryt', 'Cancel')}
          </Button>
        )}
        <Button
          variant="gold"
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="text-xs py-2 px-4 flex items-center gap-1.5"
        >
          {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {t('Spara', 'Save')}
        </Button>
      </div>
    </div>
  )
}
