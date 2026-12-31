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
  getCastingAuto,
  setCastingAuto,
  getCastingTest,
  setCastingTest,
  setCastingNewsSent,
  type CastingNewsRecord,
} from '@/services/castingNewsService'
import {
  castingMailLabels,
  removeOpenCastingMailTodos,
  syncCastingMailTodos,
} from '@/services/todoService'
import { buildCastingNews, type CastingNewsEvent } from '@/lib/castingNews'
import { toLocalIsoDate } from '@/lib/marketingSchedule'
import {
  CASTING_NEWS_KINDS,
  renderCastingNews,
  type CastingNewsContent,
  type CastingNewsKind,
  type MailLanguage,
} from '../../../../netlify/edge-functions/_shared/castingNewsHtml.ts'
import {
  addDays,
  dueKinds,
  sendWindow,
  todayInSweden,
} from '../../../../netlify/edge-functions/_shared/castingSchedule.ts'
import { Button } from '@/components/ui/Button'
import { TextInput, TextArea } from '@/components/ui/Field'

type EventForMails = CastingNewsEvent & { revealDate: string | null }
type Records = Partial<Record<CastingNewsKind, CastingNewsRecord>>

// The day each email is meant to go out
const plannedDate = (event: EventForMails, kind: CastingNewsKind): string | null => {
  const window = sendWindow(kind, {
    start: event.castingCallStart,
    deadline: event.castingCallDeadline,
  })
  if (window) return window.from
  const { castingCallStart: start, castingCallDeadline: deadline } = event
  if (kind === 'open') return start?.slice(0, 10) ?? null
  return deadline && kind === 'closed' ? addDays(deadline, 1) : null
}

interface RowProps {
  eventId: string
  event: EventForMails
  kind: CastingNewsKind
  record: CastingNewsRecord | undefined
  // Sent by the daily job on its planned date
  auto: boolean
  // How many on the casting list get each version; null until known
  languages: Record<MailLanguage, number> | null
  onChanged: () => Promise<void>
}

const CastingEmailRow = ({
  eventId,
  event,
  kind,
  record,
  auto,
  languages,
  onChanged,
}: RowProps) => {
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

  const handleToggleSent = (isSent: boolean) =>
    run(async () => {
      await setCastingNewsSent(eventId, kind, isSent)
      if (isSent) await completeCastingMailTodo(eventId, kind)
      await onChanged()
    })

  const field = (key: keyof CastingNewsContent, title: string, rows?: number) => (
    <div>
      <label className="form-label-block text-xs">{title}</label>
      {rows ? (
        <TextArea
          size="sm"
          rows={rows}
          value={draft[key]}
          onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          className="resize-y"
        />
      ) : (
        <TextInput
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
      <div className="flex items-center gap-3 pr-3">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex-1 p-3 pr-0 flex items-center gap-3 text-left"
        >
          <span className="text-accent/50">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
          <span className="font-decorative text-sm text-foreground flex-1">{label}</span>
          <span
            className={`text-[11px] ${record?.sendError ? 'text-red-400 font-semibold' : 'text-foreground/60'}`}
          >
            {record?.sendError
              ? t('Misslyckades', 'Failed')
              : record?.sentAt
                ? record.sentCount > 0
                  ? t(
                      `Skickat ${record.sentAt.slice(0, 10)} till ${record.sentCount}`,
                      `Sent ${record.sentAt.slice(0, 10)} to ${record.sentCount}`
                    )
                  : t(
                      `Markerat ${record.sentAt.slice(0, 10)}`,
                      `Marked ${record.sentAt.slice(0, 10)}`
                    )
                : planned
                  ? auto
                    ? t(`Skickas automatiskt ${planned}`, `Sends automatically ${planned}`)
                    : t(`Planerat ${planned}`, `Planned ${planned}`)
                  : t('Datum saknas', 'No date')}
          </span>
        </button>
        <input
          type="checkbox"
          checked={!!record?.sentAt}
          disabled={busy}
          onChange={(e) => handleToggleSent(e.target.checked)}
          aria-label={t(`${label}: skickat`, `${label}: sent`)}
          className="h-4 w-4 shrink-0 accent-accent"
        />
      </div>

      {open && (
        <div className="border-t border-accent/10 bg-black/20 p-4 space-y-4">
          {record?.sendError && <p className="velvet-warning-box text-xs">{record.sendError}</p>}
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
                  <Button
                    variant={preview === value ? 'gold' : 'outline'}
                    key={value}
                    type="button"
                    onClick={() => setPreview(value)}
                    className={`text-xs py-1 px-3 min-h-0`}
                  >
                    {name}
                    {languages && ` (${languages[value]})`}
                  </Button>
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
            <Button
              variant="outline"
              type="button"
              onClick={handleReset}
              disabled={busy}
              className="text-xs py-2 px-3 min-h-0 mr-auto"
            >
              {t('Återställ till mall', 'Reset to template')}
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={handleSave}
              disabled={busy}
              className="text-xs py-2 px-3 min-h-0"
            >
              {t('Spara', 'Save')}
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={handleTest}
              disabled={busy}
              className="text-xs py-2 px-3 min-h-0"
            >
              {t('Skicka test till mig', 'Send test to me')}
            </Button>
            <Button
              variant="gold"
              type="button"
              onClick={handleSend}
              disabled={busy || !!blocker}
              className="text-xs py-2 px-4 min-h-0 flex items-center gap-1.5"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('Skicka till listan', 'Send to the list')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export const CastingEmails = () => {
  const { t } = useLanguage()
  const { selectedEventId } = useCurrentEvent()
  const [loaded, setLoaded] = useState<{
    eventId: string
    event: EventForMails
    records: Records
  } | null>(null)
  const [failed, setFailed] = useState(false)
  const [languages, setLanguages] = useState<Record<MailLanguage, number> | null>(null)
  const [autoState, setAutoState] = useState<{ eventId: string; auto: boolean | null } | null>(null)
  const [testState, setTestState] = useState<{ eventId: string; test: boolean | null } | null>(null)
  const confirm = useConfirm()

  useEffect(() => {
    if (!selectedEventId) return
    let stale = false
    Promise.all([getEventMarketingData(selectedEventId), getCastingNews(selectedEventId)])
      .then(([data, records]) => {
        if (stale || !data) return
        setFailed(false)
        setLoaded({
          eventId: selectedEventId,
          event: data,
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
  }, [selectedEventId])

  useEffect(() => {
    if (!selectedEventId) return
    // Only the counts per language are wanted here, and they're the same for all three emails.
    // Without them the preview buttons just show no numbers.
    getCastingRecipients(selectedEventId, 'open')
      .then((data) => setLanguages(data.languages))
      .catch((err) => console.error('Could not count the casting list:', err))
  }, [selectedEventId])

  useEffect(() => {
    if (!selectedEventId) return
    getCastingAuto(selectedEventId).then((auto) => setAutoState({ eventId: selectedEventId, auto }))
  }, [selectedEventId])

  useEffect(() => {
    if (!selectedEventId) return
    getCastingTest(selectedEventId).then((test) => setTestState({ eventId: selectedEventId, test }))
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

  const auto = autoState?.eventId === selectedEventId ? autoState.auto : null
  const count = languages ? languages.sv + languages.en + languages.both : null

  const test = testState?.eventId === selectedEventId ? testState.test : null

  const toggleTest = async () => {
    try {
      await setCastingTest(selectedEventId, !test)
      setTestState({ eventId: selectedEventId, test: !test })
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    }
  }

  const toggleAuto = async (isAuto: boolean) => {
    if (isAuto) {
      const { event, records } = loaded
      const states = Object.fromEntries(
        CASTING_NEWS_KINDS.map((kind) => [
          kind,
          { sent_at: records[kind]?.sentAt ?? null, send_error: records[kind]?.sendError },
        ])
      )
      // Emails whose day has already come would go out on the next morning run
      const dueNow = dueKinds(
        {
          status: 'published',
          revealDate: event.revealDate,
          start: event.castingCallStart,
          deadline: event.castingCallDeadline,
        },
        states,
        todayInSweden()
      )
      const ok = await confirm({
        title: t('Skicka automatiskt?', 'Send automatically?'),
        message: `${t(
          'De tre mejlen skickas på sina datum till hela castinglistan, med sparad text eller annars mallen. Skickade mejl går inte att ångra.',
          'The three emails go to the whole casting list on their dates, using your saved text or else the template. A sent email cannot be taken back.'
        )}${
          dueNow.length
            ? ` ${t(
                `OBS: ${dueNow.length} mejl är redan aktuellt och skickas vid nästa körning, på morgonen.`,
                `Note: ${dueNow.length} email is already due and will go out at the next morning run.`
              )}`
            : ''
        }`,
        confirmLabel: t('Slå på', 'Switch on'),
      })
      if (!ok) return
    }
    try {
      await setCastingAuto(selectedEventId, isAuto)
      setAutoState({ eventId: selectedEventId, auto: isAuto })
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
      return
    }
    // The to-dos are only needed when someone has to send the emails by hand
    try {
      if (isAuto) await removeOpenCastingMailTodos(selectedEventId)
      else {
        const { castingCallStart, castingCallDeadline } = loaded.event
        await syncCastingMailTodos(
          selectedEventId,
          { start: castingCallStart, deadline: castingCallDeadline },
          castingMailLabels(t)
        )
      }
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte uppdatera att göra-listan.', 'Could not update the to-do list.'))
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h3 className="font-decorative text-lg text-foreground/90">Casting call</h3>
        <div className="flex items-center gap-3 sm:justify-end">
          <p className="text-[11px] text-foreground/50">
            {auto
              ? t('Mejlen skickas automatiskt till', 'The emails are sent automatically to')
              : t('På castinglistan', 'On the casting list')}
            : {count ?? '…'} {t('personer', 'people')}
          </p>
          {auto !== null && (
            <label className="flex items-center gap-1.5 text-[11px] text-foreground/70">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => toggleAuto(e.target.checked)}
                className="accent-accent"
              />
              {t('Automatiskt', 'Automatic')}
            </label>
          )}
          {test !== null && (
            <Button
              variant="outline"
              type="button"
              onClick={toggleTest}
              className="text-[11px] py-1 px-3 min-h-0"
            >
              {test ? t('Avbryt test', 'Cancel test') : t('Testa utskicket', 'Test the send')}
            </Button>
          )}
        </div>
      </div>
      {test && (
        <p className="text-xs text-accent">
          {t(
            'Test väntar: nästa körning skickar öppningsmejlet bara till velvet-inkorgen. Sparad text används, annars mallen.',
            'Test waiting: the next run sends the opening email to the velvet inbox only. Saved text is used, or else the template.'
          )}
        </p>
      )}
      {CASTING_NEWS_KINDS.map((kind) => (
        <CastingEmailRow
          key={`${loaded.eventId}-${kind}`}
          eventId={loaded.eventId}
          event={loaded.event}
          kind={kind}
          auto={!!auto}
          record={loaded.records[kind]}
          languages={languages}
          onChanged={refresh}
        />
      ))}
    </div>
  )
}
