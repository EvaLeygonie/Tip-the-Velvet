import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, Copy, RotateCcw, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { saveMarketingPostContent, type FixedMarketingPostType } from '@/services/marketingService'
import { Button, IconButton } from '@/components/ui/Button'
import { TextInput, TextArea } from '@/components/ui/Field'

interface StandardPostRowProps {
  eventId: string
  postType: FixedMarketingPostType
  label: string
  // Computed from POST_SCHEDULE's offset — shown whenever no manual override is set.
  suggestedDateIso: string | null
  // A manual override, saved via setMarketingPostDate — wins over suggestedDateIso.
  savedPostDate: string | null
  isPosted: boolean
  savedContent: string | null
  // null when this post type has no template (see POST_SCHEDULE's hasTemplate) — the row
  // still opens so the board can write and save something from scratch.
  generateText: (() => string) | null
  onToggle: (checked: boolean) => void
  onSaved: (content: string) => void
  onDateChanged: (postDate: string | null) => void
  // Extra header button only a specific post type needs (e.g. the Sponsors post's "download
  // all sponsor logos") — rendered right before the copy button. Direct feedback 2026-09-22.
  headerAction?: ReactNode
}

// Mirrors CustomPostRow.tsx's collapse-to-summary/expand-to-edit shape. The saved `content`
// is the record of what actually got posted — the row shows the live template output only
// until the board saves an edit, after which the saved text wins (see marketingService's
// getMarketingPosts).
export const StandardPostRow = ({
  eventId,
  postType,
  label,
  suggestedDateIso,
  savedPostDate,
  isPosted,
  savedContent,
  generateText,
  onToggle,
  onSaved,
  onDateChanged,
  headerAction,
}: StandardPostRowProps) => {
  const { t } = useLanguage()
  const [isExpanded, setIsExpanded] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [draft, setDraft] = useState(() => savedContent ?? (generateText ? generateText() : ''))

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(draft)
      toast.success(t('Text kopierad!', 'Text copied!'))
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte kopiera.', 'Could not copy.'))
    }
  }

  const handleReset = () => {
    if (!generateText) return
    setDraft(generateText())
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      await saveMarketingPostContent(eventId, postType, draft)
      onSaved(draft)
      toast.success(t('Sparat!', 'Saved!'))
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="admin-panel velvet-surface transition-all duration-300 overflow-hidden"
      style={{ padding: 0 }}
    >
      <div
        className="p-3 flex flex-wrap sm:flex-nowrap items-center gap-3 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="text-accent/50 shrink-0">
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
        <span className="font-decorative text-sm text-foreground flex-1 min-w-0 truncate">
          {label}
        </span>
        {/* Buttons cluster left of the date, date sits right next to the checkbox — matches
            ArtistOverviewCard's (buttons, then date-or-revealed, then checkbox) order, so
            the date/checkbox pair lines up the same way on every row regardless of whether
            a given row has an extra headerAction button. Direct feedback 2026-09-22. */}
        {headerAction && (
          <span onClick={(e) => e.stopPropagation()} className="shrink-0">
            {headerAction}
          </span>
        )}
        <IconButton
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            handleCopyText()
          }}
          title={t('Kopiera text', 'Copy text')}
        >
          <Copy className="h-3.5 w-3.5" />
        </IconButton>
        {/* On phones the date drops to its own line, so the title stays readable */}
        <span className="order-last basis-full pl-7 sm:order-none sm:basis-auto sm:pl-0">
          <TextInput
            size="xs"
            type="date"
            value={savedPostDate ?? suggestedDateIso ?? ''}
            title={
              savedPostDate
                ? t('Manuellt datum', 'Manual date')
                : t('Föreslaget datum', 'Suggested date')
            }
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onDateChanged(e.target.value || null)}
            // Inline width, not a w-[…] utility class — index.css's global
            // input[type='date'] { width: 100% } rule (needed elsewhere for full-width form
            // fields) otherwise wins the cascade here and stretches the input to fill the
            // row, shoving the checkbox out of view. An inline style always beats an external
            // stylesheet rule, so it's the reliable way to override it locally without
            // touching the global rule.
            style={{ width: '150px' }}
            className="text-xs shrink-0 !h-10"
          />
        </span>
        <input
          type="checkbox"
          checked={isPosted}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onToggle(e.target.checked)}
          className="h-4 w-4 accent-accent shrink-0"
        />
      </div>

      {isExpanded && (
        <div
          className="border-t border-accent/10 bg-black/20 p-4 space-y-3 cursor-default"
          onClick={(e) => e.stopPropagation()}
        >
          <TextArea
            size="sm"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              generateText
                ? undefined
                : t(
                    'Ingen mall för detta inlägg — skriv texten här.',
                    'No template for this post — write the text here.'
                  )
            }
            className="min-h-[160px] resize-y"
          />
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-accent/10">
            {generateText ? (
              <Button variant="small" type="button" onClick={handleReset} className="py-2">
                <RotateCcw className="h-3.5 w-3.5" />
                {t('Återställ till mall', 'Reset to template')}
              </Button>
            ) : (
              <span />
            )}
            <Button
              variant="gold"
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="text-xs py-2 px-4 min-h-0 flex items-center gap-1.5"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('Spara', 'Save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
