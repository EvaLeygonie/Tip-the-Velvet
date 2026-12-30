import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { HOLIDAY_POSTS, nextOccurrence } from '@/lib/holidayPosts'
import { toLocalIsoDate } from '@/lib/marketingSchedule'
import { getPostedHolidays, setHolidayPosted } from '@/services/marketingService'

// Recurring holiday posts, soonest first. The text can be adjusted before copying; the
// adjustment is not saved — permanent wording lives in src/lib/holidayPosts.ts.
export const HolidayPosts = () => {
  const { t, language } = useLanguage()
  const [open, setOpen] = useState<string | null>(null)
  const [texts, setTexts] = useState<Record<string, string>>({})

  const [posted, setPosted] = useState<Set<string>>(new Set())

  useEffect(() => {
    getPostedHolidays()
      .then((keys) => setPosted(new Set(keys)))
      .catch((err) => console.error('Kunde inte hämta högtidsinlägg:', err))
  }, [])

  const mark = (key: string, isPosted: boolean) =>
    setPosted((prev) => {
      const next = new Set(prev)
      if (isPosted) next.add(key)
      else next.delete(key)
      return next
    })

  const toggle = async (holidayId: string, dateIso: string, isPosted: boolean) => {
    const key = `${holidayId}:${dateIso}`
    mark(key, isPosted)
    try {
      await setHolidayPosted(holidayId, dateIso, isPosted)
    } catch (err) {
      console.error(err)
      mark(key, !isPosted)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    }
  }

  const posts = HOLIDAY_POSTS.map((post) => ({ post, date: nextOccurrence(post) })).sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  )

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('Text kopierad!', 'Text copied!'))
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte kopiera.', 'Could not copy.'))
    }
  }

  return (
    <div className="space-y-2">
      {posts.map(({ post, date }) => {
        const text = texts[post.id] ?? post.text
        const name = t(post.nameSv, post.nameEng)
        const isOpen = open === post.id
        const dateIso = toLocalIsoDate(date)
        return (
          <div key={post.id} className="admin-panel velvet-surface overflow-hidden !p-0">
            <div className="flex items-center gap-3 p-3">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : post.id)}
                aria-expanded={isOpen}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-accent/50" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-accent/50" />
                )}
                <span className="min-w-0 flex-1 truncate font-decorative text-sm text-foreground">
                  {name}
                </span>
              </button>
              <button
                type="button"
                onClick={() => copy(text)}
                title={t('Kopiera text', 'Copy text')}
                aria-label={t('Kopiera text', 'Copy text')}
                className="shrink-0 rounded border border-accent/20 p-1.5 text-accent transition-colors hover:bg-accent hover:text-black"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <span className="shrink-0 font-mono text-xs text-foreground/50">
                {date.toLocaleDateString(language === 'sv' ? 'sv-SE' : 'en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
              <input
                type="checkbox"
                checked={posted.has(`${post.id}:${dateIso}`)}
                onChange={(e) => toggle(post.id, dateIso, e.target.checked)}
                aria-label={t(`${name}: postat`, `${name}: posted`)}
                className="h-4 w-4 shrink-0 accent-accent"
              />
            </div>
            {isOpen && (
              <div className="space-y-2 border-t border-accent/10 bg-black/20 p-4">
                <textarea
                  rows={14}
                  aria-label={name}
                  value={text}
                  onChange={(e) => setTexts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  className="w-full rounded-lg border border-accent/10 bg-black/30 p-3 text-sm leading-relaxed text-foreground/90 outline-none [color-scheme:dark] focus:border-accent/40"
                />
                <p className="text-xs italic text-foreground/50">
                  {t(
                    'Ändringar här följer med när du kopierar, men sparas inte.',
                    'Changes here are included when you copy, but are not saved.'
                  )}
                </p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
