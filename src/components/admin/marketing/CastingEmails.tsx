import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { useConfirm } from '@/contexts/ConfirmContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { getEventMarketingData } from '@/services/eventService'
import {
  completeCastingMailTodo,
  getCastingNews,
  getCastingRecipients,
  saveCastingNews,
  sendCastingNews,
  sendCastingTest,
  type CastingNewsRecord,
} from '@/services/castingNewsService'
import { buildCastingNews, type CastingNewsEvent } from '@/lib/castingNews'
import { toLocalIsoDate } from '@/lib/marketingSchedule'
import {
  CASTING_NEWS_KINDS,
  renderCastingNews,
  type CastingNewsContent,
  type CastingNewsKind,
  type MailLanguage,
} from '../../../../netlify/edge-functions/_shared/castingNewsHtml.ts'

type EventForMails = CastingNewsEvent & { revealDate: string | null }
type Records = Partial<Record<CastingNewsKind, CastingNewsRecord>>

const shiftDate = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00`)
  date.setDate(date.getDate() + days)
  return toLocalIsoDate(date)
}

// The day each email is meant to go out, matching the dashboard to-dos
const plannedDate = (event: EventForMails, kind: CastingNewsKind): string | null => {
  const { castingCallStart: start, castingCallDeadline: deadline } = event
  if (kind === 'open') return start?.slice(0, 10) ?? null
  if (!deadline) return null
  return shiftDate(deadline, kind === 'reminder' ? -7 : 1)
}

interface RowProps {
  eventId: string
  event: EventForMails
  kind: CastingNewsKind
  record: CastingNewsRecord | undefined
  // How many on the casting list get each version; null until known
  languages: Record<MailLanguage, number> | null
  onChanged: () => Promise<void>
}

const CastingEmailRow = ({ eventId, event, kind, record, languages, onChanged }: RowProps) => {
  const { t } = useLanguage()
  const confirm = useConfirm()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<CastingNewsContent>(
    () => record?.content ?? buildCastingNews(event, kind)
  )
  const [preview, setPreview] = useState<MailLanguage>('sv')
  const [busy, setBusy] = useState(false)

  const label = {
    open: t('Casting call öppnar', 'Casting call opens'),
    reminder: t('En vecka kvar', 'One week left'),
    closed: t('Casting call stängt', 'Casting call closed'),
  }[kind]

  const planned = plannedDate(event, kind)
  const deadline = event.castingCallDeadline?.slice(0, 10)
  const today = toLocalIsoDate(new Date())
  // Why this email can't be sent at all
  const blocker =
    !event.castingCallDeadline || (kind === 'open' && !event.castingCallStart)
      ? t(
          'Fyll i castingens start- och slutdatum i eventredigeraren först.',
          'Set the casting start and end dates in the event editor first.'
        )
      : kind !== 'closed' && deadline! < today
        ? t('Sista ansökningsdag har passerat.', 'The deadline has passed.')
        : null

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (err) {
      console.error(err)
      toast.error(
        err instanceof Error ? err.message : t('Något gick fel.', 'Something went wrong.')
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSave = () =>
    run(async () => {
      await saveCastingNews(eventId, kind, draft)
      await onChanged()
      toast.success(t('Sparat!', 'Saved!'))
    })

  const handleReset = () =>
    run(async () => {
      await saveCastingNews(eventId, kind, null)
      setDraft(buildCastingNews(event, kind))
      await onChanged()
    })

  const handleTest = () =>
    run(async () => {
      const { sentTo } = await sendCastingTest(eventId, kind, draft, preview)
      toast.success(t(`Test skickat till ${sentTo}`, `Test sent to ${sentTo}`))
    })

  const handleSend = () =>
    run(async () => {
      const { total, remaining } = await getCastingRecipients(eventId, kind)
      if (remaining === 0) {
        toast.info(
          total === 0
            ? t('Castinglistan är tom.', 'The casting list is empty.')
            : t('Alla på listan har redan fått mejlet.', 'Everyone on the list already has it.')
        )
        return
      }

      const warnings = [
        kind === 'open' && event.revealDate && today < event.revealDate.slice(0, 10)
          ? t('OBS: temat är inte avslöjat än!', 'Note: the theme has not been revealed yet!')
          : '',
        planned && today < planned
          ? t(`Planerat datum är ${planned}.`, `The planned date is ${planned}.`)
          : '',
      ].join(' ')

      const ok = await confirm({
        title: label,
        message: t(
          `Skicka till ${remaining} personer på castinglistan? Det går inte att ångra. ${warnings}`,
          `Send to ${remaining} people on the casting list? This can't be undone. ${warnings}`
        ),
        confirmLabel: t('Skicka', 'Send'),
      })
      if (!ok) return

      try {
        const { sent } = await sendCastingNews(eventId, kind, draft)
        toast.success(t(`Skickat till ${sent} personer!`, `Sent to ${sent} people!`))
        await completeCastingMailTodo(eventId, kind)
      } finally {
        await onChanged()
      }
    })

  const field = (key: keyof CastingNewsContent, title: string, rows?: number) => (
    <div>
      <label className="form-label-block text-xs">{title}</label>
      {rows ? (
        <textarea
          rows={rows}
          value={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          className="velvet-textarea resize-y"
        />
      ) : (
        <input
          type="text"
          value={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          className="w-full"
        />
      )}
    </div>
  )

  return (
    <div className="admin-panel velvet-surface overflow-hidden" style={{ padding: 0 }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full p-3 flex items-center gap-3 text-left"
      >
        <span className="text-accent/50">
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
        <span className="font-decorative text-sm text-foreground flex-1">{label}</span>
        <span className="text-[11px] text-foreground/60">
          {record?.sentAt
            ? t(
                `Skickat ${record.sentAt.slice(0, 10)} till ${record.sentCount}`,
                `Sent ${record.sentAt.slice(0, 10)} to ${record.sentCount}`
              )
            : planned
              ? t(`Planerat ${planned}`, `Planned ${planned}`)
              : t('Datum saknas', 'No date')}
        </span>
      </button>

      {open && (
        <div className="border-t border-accent/10 bg-black/20 p-4 space-y-4">
          {record?.content && (
            <p className="text-xs text-foreground/60">
              {t(
                'Sparad text. Ändringar i eventet följer inte med förrän du återställer.',
                'Saved text. Changes to the event do not show up until you reset it.'
              )}
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              {field('subjectSv', 'Ämne (svenska)')}
              {field('bodySv', 'Text (svenska)', 8)}
            </div>
            <div className="space-y-2">
              {field('subjectEng', 'Subject (English)')}
              {field('bodyEng', 'Text (English)', 8)}
            </div>
          </div>

          {!(event.castingInfoSv && event.castingInfoEng) && kind === 'open' && (
            <p className="velvet-warning-box text-xs">
              {t(
                'Castinginfo saknas på eventet (på ett eller båda språken).',
                'The event has no casting info (in one or both languages).'
              )}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-xs text-foreground/60">
              {t(
                'Varje person får en version, på sitt sparade språk. Saknas språk får de båda i samma mejl.',
                'Each person gets one version, in their saved language. With no language saved, they get both in one email.'
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-foreground/60">{t('Förhandsvisa:', 'Preview:')}</span>
              {(
                [
                  ['sv', 'Svenska'],
                  ['en', 'English'],
                  ['both', t('Inget språk sparat', 'No language saved')],
                ] as const
              )
                .filter(([value]) => value !== 'both' || languages?.both !== 0)
                .map(([value, name]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPreview(value)}
                    className={`${preview === value ? 'btn-gold' : 'btn-gold-outline'} text-xs py-1 px-3 min-h-0`}
                  >
                    {name}
                    {languages && ` (${languages[value]})`}
                  </button>
                ))}
            </div>
            <iframe
              title={t('Förhandsvisning', 'Preview')}
              sandbox=""
              srcDoc={renderCastingNews(draft, kind, preview, '#').html}
              className="w-full h-[480px] rounded border border-accent/20"
            />
          </div>

          {blocker && <p className="velvet-warning-box text-xs">{blocker}</p>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={busy}
              className="btn-gold-outline text-xs py-2 px-3 min-h-0 mr-auto"
            >
              {t('Återställ till mall', 'Reset to template')}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={busy}
              className="btn-gold-outline text-xs py-2 px-3 min-h-0"
            >
              {t('Spara', 'Save')}
            </button>
            <button
              type="button"
              onClick={handleTest}
              disabled={busy}
              className="btn-gold-outline text-xs py-2 px-3 min-h-0"
            >
              {t('Skicka test till mig', 'Send test to me')}
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={busy || !!blocker}
              className="btn-gold text-xs py-2 px-4 min-h-0 flex items-center gap-1.5"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('Skicka till listan', 'Send to the list')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export const CastingEmails = () => {
  const { t } = useLanguage()
  const { selectedEventId, selectedEvent } = useCurrentEvent()
  const [loaded, setLoaded] = useState<{
    eventId: string
    event: EventForMails
    records: Records
  } | null>(null)
  const [failed, setFailed] = useState(false)
  const [languages, setLanguages] = useState<Record<MailLanguage, number> | null>(null)

  const castingInfoSv = selectedEvent?.casting_info_sv ?? null
  const castingInfoEng = selectedEvent?.casting_info_eng ?? null

  useEffect(() => {
    if (!selectedEventId) return
    let stale = false
    Promise.all([getEventMarketingData(selectedEventId), getCastingNews(selectedEventId)])
      .then(([data, records]) => {
        if (stale || !data) return
        setFailed(false)
        setLoaded({
          eventId: selectedEventId,
          event: { ...data, castingInfoSv, castingInfoEng },
          records,
        })
      })
      .catch((err) => {
        console.error('Could not load casting emails:', err)
        if (!stale) setFailed(true)
      })
    return () => {
      stale = true
    }
  }, [selectedEventId, castingInfoSv, castingInfoEng])

  useEffect(() => {
    if (!selectedEventId) return
    // Only the counts per language are wanted here, and they're the same for all three emails.
    // Without them the preview buttons just show no numbers.
    getCastingRecipients(selectedEventId, 'open')
      .then((data) => setLanguages(data.languages))
      .catch((err) => console.error('Could not count the casting list:', err))
  }, [selectedEventId])

  const refresh = async () => {
    const records = await getCastingNews(selectedEventId)
    setLoaded((current) => (current ? { ...current, records } : current))
  }

  if (failed) {
    return (
      <p className="velvet-warning-box text-sm">
        {t('Kunde inte hämta mejlen.', 'Could not load the emails.')}
      </p>
    )
  }
  if (loaded?.eventId !== selectedEventId) return null

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h3 className="font-decorative text-lg text-foreground/90">Casting call</h3>
        <p className="text-[11px] text-foreground/50 sm:text-right">
          {t(
            'Skickas härifrån till alla med taggen Casting i Mailchimp, på deras språk. Inget skickas av sig självt.',
            'Sent from here to everyone tagged Casting in Mailchimp, in their language. Nothing sends by itself.'
          )}
        </p>
      </div>
      {CASTING_NEWS_KINDS.map((kind) => (
        <CastingEmailRow
          key={`${loaded.eventId}-${kind}`}
          eventId={loaded.eventId}
          event={loaded.event}
          kind={kind}
          record={loaded.records[kind]}
          languages={languages}
          onChanged={refresh}
        />
      ))}
    </div>
  )
}
