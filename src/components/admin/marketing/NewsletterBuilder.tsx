import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { buildPostText, eventPageUrl, sortArtistsForReveal, type PostSources } from './postText'
import {
  NEWSLETTER_PRESETS,
  composeNewsletter,
  splitPost,
  type Bilingual,
  type BlockId,
  type NewsletterPreset,
} from '@/lib/newsletter'
import { POST_SCHEDULE, computeScheduledDate, toLocalIsoDate } from '@/lib/marketingSchedule'
import { getSentNewsletters, setNewsletterSent } from '@/services/marketingService'
import { isTicketReleased } from '@/lib/utils'
import type { FixedMarketingPost, FixedMarketingPostType } from '@/services/marketingService'
import { Button } from '@/components/ui/Button'
import { TextInput } from '@/components/ui/Field'

interface Props {
  sources: PostSources
  postRecords: Record<FixedMarketingPostType, FixedMarketingPost>
}

const SITE_URL = 'https://www.tipthevelvet.nu'

export const NewsletterBuilder = ({ sources, postRecords }: Props) => {
  const { t, language } = useLanguage()
  const { event, performers } = sources
  const [preset, setPreset] = useState<NewsletterPreset>(NEWSLETTER_PRESETS[0])
  const [selected, setSelected] = useState<BlockId[]>(NEWSLETTER_PRESETS[0].blocks)

  // null shows the suggested subject
  const [subjectDraft, setSubjectDraft] = useState<string | null>(null)

  const choose = (next: NewsletterPreset) => {
    setSubjectDraft(null)
    setPreset(next)
    setSelected(next.blocks)
  }

  const blockIds: BlockId[] = [
    ...POST_SCHEDULE.map((item) => item.type),
    'host_headliners' as const,
  ]
  const blockName = (id: BlockId) => {
    if (id === 'host_headliners') return t('Host och headliners', 'Host and headliners')
    const item = POST_SCHEDULE.find((i) => i.type === id)!
    return language === 'sv' ? item.labelSv : item.labelEng
  }

  const stars = sortArtistsForReveal(performers).filter((row) => row.lineup_role !== 'performer')
  const warnings: string[] = []

  const block = (id: BlockId): Bilingual => {
    if (id === 'host_headliners') {
      if (stars.length === 0) {
        warnings.push(t('Ingen host eller headliner är bokad.', 'No host or headliner is booked.'))
      }
      const text = (isSv: boolean) =>
        stars
          .map(({ performer, lineup_role }) => {
            const bio = (isSv ? performer.bio_sv : performer.bio_eng)?.trim()
            if (!bio) {
              warnings.push(
                t(
                  `${performer.performer_name} saknar presentation.`,
                  `${performer.performer_name} has no bio.`
                )
              )
            }
            const role = lineup_role === 'host' ? 'Host' : 'Headliner'
            return [
              `✨ ${role}: ${performer.performer_name}`,
              bio,
              `${SITE_URL}/performers/${performer.slug}`,
            ]
              .filter(Boolean)
              .join('\n')
          })
          .join('\n\n')
      return { sv: text(true), eng: text(false) }
    }

    // What the board saved on the Posts tab wins over the standard text
    const post = postRecords[id].content ?? buildPostText(id, sources)
    if (post.includes('[')) {
      warnings.push(
        t(
          `"${blockName(id)}" har en lucka inom [ ] att fylla i.`,
          `"${blockName(id)}" has a [ ] gap to fill in.`
        )
      )
    }
    const parts = splitPost(post, event.title)
    if (parts) return parts
    warnings.push(
      t(
        `"${blockName(id)}" saknar flaggorna 🇸🇪 / 🇬🇧 och kunde inte delas upp.`,
        `"${blockName(id)}" is missing the 🇸🇪 / 🇬🇧 flags and could not be split.`
      )
    )
    return { sv: post, eng: post }
  }

  const blocks = blockIds.filter((id) => selected.includes(id)).map(block)

  const revealsArtists = selected.some((id) =>
    ['host_headliners', 'artists_all_together', 'one_week_left', 'lets_go', 'thank_you'].includes(
      id
    )
  )
  const hidden = (selected.includes('artists_all_together') ? performers : stars).filter(
    (row) => !row.is_revealed
  )
  if (revealsArtists && hidden.length > 0) {
    warnings.push(
      t(
        `Inte avslöjade än: ${hidden.map((r) => r.performer.performer_name).join(', ')}.`,
        `Not revealed yet: ${hidden.map((r) => r.performer.performer_name).join(', ')}.`
      )
    )
  }

  const date = (locale: string) =>
    event.eventStart
      ? new Date(event.eventStart).toLocaleDateString(locale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : ''
  const mail = composeNewsletter(
    {
      title: event.title,
      dateSv: date('sv-SE'),
      dateEng: date('en-GB'),
      location: event.location,
      ticketUrl:
        event.ticketUrl && isTicketReleased(event.ticketReleaseDate) ? event.ticketUrl : null,
      eventUrl: event.slug ? eventPageUrl(event.slug) : null,
    },
    blocks
  )
  const subject = subjectDraft ?? `${preset.subjectSv} / ${preset.subjectEng}: ${event.title}`

  const [sent, setSent] = useState<Record<string, string>>({})

  useEffect(() => {
    getSentNewsletters(event.id)
      .then(setSent)
      .catch((err) => console.error('Could not load sent newsletters:', err))
  }, [event.id])

  const toggleSent = async (isSent: boolean) => {
    const id = preset.id
    const previous = sent[id]
    const sentAt = isSent ? new Date().toISOString() : null
    const apply = (value: string | null | undefined) =>
      setSent((current) => {
        const next = { ...current }
        if (value == null) delete next[id]
        else next[id] = value
        return next
      })
    apply(sentAt)
    try {
      await setNewsletterSent(event.id, id, sentAt)
    } catch (err) {
      console.error(err)
      apply(previous)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    }
  }

  const sendPost = POST_SCHEDULE.find((i) => i.type === preset.sendWith)!
  const computed = computeScheduledDate(sendPost, event)
  const sendDate =
    postRecords[preset.sendWith].postDate ?? (computed ? toLocalIsoDate(computed) : null)

  const copy = async (write: () => Promise<void>) => {
    try {
      await write()
      toast.success(t('Kopierat!', 'Copied!'))
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte kopiera.', 'Could not copy.'))
    }
  }
  // Both formats, so Mailchimp's editor keeps the paragraphs and links
  const copyBody = () =>
    copy(() =>
      navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([mail.html], { type: 'text/html' }),
          'text/plain': new Blob([mail.text], { type: 'text/plain' }),
        }),
      ])
    )

  const label = 'block text-[11px] uppercase tracking-widest text-accent/80 mb-1.5'

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h3 className="font-decorative text-lg text-foreground/90">
          {t('Nyhetsbrev', 'Newsletter')}
        </h3>
        <p className="text-[11px] text-foreground/50 sm:text-right">
          {t(
            'Kopiera till Mailchimp. Texten hämtas från fliken Inlägg.',
            'Copy into Mailchimp. The text comes from the Posts tab.'
          )}
        </p>
      </div>

      <div className="admin-panel velvet-surface p-4 sm:p-5 space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {NEWSLETTER_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => choose(item)}
              aria-pressed={preset.id === item.id}
              className={`rounded-lg border px-2 py-2 min-h-[3rem] text-xs leading-snug transition-colors ${
                preset.id === item.id
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-accent/15 text-foreground/70 hover:border-accent/50'
              }`}
            >
              {item.id in sent && (
                <span aria-label={t('Skickat', 'Sent')} className="mr-1 text-green-400">
                  ✓
                </span>
              )}
              {language === 'sv' ? item.nameSv : item.nameEng}
            </button>
          ))}
        </div>

        <div className="gold-divider" />

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="newsletter-subject" className={label}>
              {t('Ämnesrad', 'Subject')}
            </label>
            <span className="flex items-center gap-3 text-[11px] text-foreground/50">
              {preset.id in sent
                ? t(
                    `Skickat ${toLocalIsoDate(new Date(sent[preset.id]))}`,
                    `Sent ${toLocalIsoDate(new Date(sent[preset.id]))}`
                  )
                : sendDate && t(`Planerat utskick ${sendDate}`, `Planned for ${sendDate}`)}
              <label className="flex items-center gap-1.5 text-foreground/70">
                <input
                  type="checkbox"
                  checked={preset.id in sent}
                  onChange={(e) => toggleSent(e.target.checked)}
                  className="accent-accent"
                />
                {t('Skickat', 'Sent')}
              </label>
            </span>
          </div>
          <div className="flex items-stretch gap-2">
            <TextInput
              size="sm"
              id="newsletter-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubjectDraft(e.target.value)}
              className="flex-1 min-w-0 text-sm h-[46px]"
            />
            <button
              type="button"
              onClick={() => copy(() => navigator.clipboard.writeText(subject))}
              title={t('Kopiera ämnesraden', 'Copy the subject')}
              aria-label={t('Kopiera ämnesraden', 'Copy the subject')}
              className="shrink-0 px-3.5 rounded-lg border border-accent/20 text-accent hover:bg-accent hover:text-black transition-colors"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <span className={label}>{t('Mejltext', 'Email text')}</span>
          <iframe
            title={t('Förhandsvisning av nyhetsbrevet', 'Newsletter preview')}
            sandbox=""
            // Coloured for reading here only; the copied text takes Mailchimp's own styling
            srcDoc={`<style>:root{color-scheme:dark;scrollbar-color:#3a3030 #141111}body{margin:0;padding:8px 20px;background:#141111;color:#d8d0d0;font:14px/1.6 Helvetica,Arial,sans-serif}a{color:#d4af37}hr{border:0;border-top:1px solid #3a3030;margin:24px 0}</style>${mail.html}`}
            className="w-full h-80 rounded-lg border border-accent/20"
            style={{ colorScheme: 'dark' }}
          />
        </div>

        {warnings.length > 0 && (
          <div className="velvet-warning-box text-xs">
            {[...new Set(warnings)].map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        )}

        <details>
          <summary className="cursor-pointer text-[11px] uppercase tracking-widest text-accent/80">
            {t('Ändra innehåll', 'Change what is in it')}
          </summary>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-2.5 mt-4">
            {blockIds.map((id) => (
              <label key={id} className="flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  className="shrink-0"
                  checked={selected.includes(id)}
                  onChange={(e) =>
                    setSelected((current) =>
                      e.target.checked ? [...current, id] : current.filter((b) => b !== id)
                    )
                  }
                />
                {blockName(id)}
              </label>
            ))}
          </div>
        </details>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end pt-4 border-t border-accent/10">
          {event.imageId && (
            <a
              href={`https://res.cloudinary.com/${import.meta.env.VITE_CLOUDINARY_CLOUD_NAME}/image/upload/fl_attachment/${event.imageId}`}
              target="_blank"
              rel="noreferrer"
              className="btn-gold-outline justify-center text-xs py-2 px-4 min-h-0 sm:mr-auto"
            >
              {t('Ladda ner eventbilden', 'Download event image')}
            </a>
          )}
          <Button
            variant="gold"
            type="button"
            onClick={copyBody}
            className="justify-center text-xs py-2 px-4 min-h-0 flex items-center gap-1.5"
          >
            <Copy className="h-3.5 w-3.5" />
            {t('Kopiera mejltexten', 'Copy email text')}
          </Button>
        </div>
      </div>
    </div>
  )
}
