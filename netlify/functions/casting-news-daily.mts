// Runs once a day and sends the casting call emails that are due, for events where the board has
// switched on automatic sending. The board gets an email about each send and each failure. It also
// carries out requested test runs, which go to the board address only. Then it emails the board
// the event reminders that have come due.
import { buildCastingNews } from '../../src/lib/castingNews.ts'
import type { CastingNewsKind } from '../edge-functions/_shared/castingNewsHtml.ts'
import { dueKinds, todayInSweden } from '../edge-functions/_shared/castingSchedule.ts'
import {
  castingEmail,
  castingList,
  deliver,
  recordSendError,
  resend,
  type Db,
} from '../edge-functions/_shared/castingSend.ts'
import { runTodoReminders } from '../edge-functions/_shared/todoReminders.ts'

const BOARD_EMAIL = 'velvet.gbg@gmail.com'

const KIND_NAMES: Record<CastingNewsKind, string> = {
  open: 'Casting call öppnar',
  reminder: 'En vecka kvar',
  closed: 'Casting call stängt',
}

interface EventRow {
  id: string
  title: string
  subtitle: string | null
  location: string | null
  status: string | null
  event_start: string | null
  reveal_date: string | null
  casting_call_start: string | null
  casting_call_deadline: string | null
  casting_info_sv: string | null
  casting_info_eng: string | null
}

const EVENT_FIELDS =
  'id,title,subtitle,location,status,event_start,reveal_date,casting_call_start,casting_call_deadline,casting_info_sv,casting_info_eng'

interface MailRow {
  kind: CastingNewsKind
  subject_sv: string | null
  subject_eng: string | null
  body_sv: string | null
  body_eng: string | null
  sent_at: string | null
  sent_hashes: string[]
  send_error: string | null
}

// The board's saved text, or else the template filled in from the event
const contentFor = (event: EventRow, kind: CastingNewsKind, row: MailRow | undefined) =>
  row?.subject_sv && row.subject_eng && row.body_sv && row.body_eng
    ? {
        subjectSv: row.subject_sv,
        subjectEng: row.subject_eng,
        bodySv: row.body_sv,
        bodyEng: row.body_eng,
      }
    : buildCastingNews(
        {
          title: event.title,
          subtitle: event.subtitle,
          location: event.location,
          eventStart: event.event_start,
          castingCallStart: event.casting_call_start,
          castingCallDeadline: event.casting_call_deadline,
          castingInfoSv: event.casting_info_sv,
          castingInfoEng: event.casting_info_eng,
        },
        kind
      )

export const runCastingSchedule = async (
  env: Record<string, string | undefined>,
  today: string
) => {
  const supabaseUrl = env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  const apiKey = env.MAILCHIMP_API_KEY
  const audienceId = env.MAILCHIMP_AUDIENCE_ID
  const resendKey = env.RESEND_API_KEY
  if (!supabaseUrl || !serviceKey || !apiKey?.includes('-') || !audienceId || !resendKey) {
    console.error('Casting emails: a setting is missing in Netlify.')
    return
  }

  const db: Db = (path, init = {}) =>
    fetch(`${supabaseUrl}${path}`, {
      ...init,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    })
  const read = async <T,>(path: string): Promise<T> => {
    const res = await db(path)
    if (!res.ok) throw new Error(`Databasen svarade ${res.status}.`)
    return (await res.json()) as T
  }
  const tellBoard = async (subject: string, text: string) => {
    const res = await resend(resendKey, '/emails', {
      from: 'Tip the Velvet <info@tipthevelvet.nu>',
      to: [BOARD_EMAIL],
      subject,
      text,
    })
    if (!res.ok) console.error('Casting emails: could not notify the board:', res.status)
  }
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

  // The opening email, to the board address only. Nothing is recorded as sent, and the request is
  // cleared whatever happens, so it never repeats by itself.
  const runTests = async () => {
    let tests: (EventRow & { casting_mails_auto: boolean })[]
    try {
      tests = await read(
        `/rest/v1/events?casting_mails_test=is.true&select=${EVENT_FIELDS},casting_mails_auto`
      )
    } catch (error) {
      console.error('Casting emails: could not look for test runs:', error)
      return
    }
    for (const event of tests) {
      try {
        const rows = await read<MailRow[]>(
          `/rest/v1/casting_news_mails?event_id=eq.${event.id}&kind=eq.open&select=*`
        )
        const content = contentFor(event, 'open', rows[0])
        const count = (await castingList(apiKey, audienceId)).length
        // The same batch endpoint as the real send
        const res = await resend(resendKey, '/emails/batch', [
          castingEmail(BOARD_EMAIL, 'both', 'open', content, apiKey),
        ])
        if (!res.ok) throw new Error(`Resend svarade ${res.status}.`)
        await tellBoard(
          `Test klart: ${event.title}`,
          `Testmejlet har skickats till den här adressen.\n` +
            `Det riktiga mejlet skulle gå till ${count} personer den ${event.casting_call_start ?? '(startdatum saknas)'}.\n` +
            `Automatiskt utskick är ${event.casting_mails_auto ? 'PÅ' : 'AV. Slå på det för att mejlet ska gå ut'}.`
        )
      } catch (error) {
        console.error(error)
        await tellBoard(`Testet misslyckades: ${event.title}`, message(error))
      }
      const cleared = await db(`/rest/v1/events?id=eq.${event.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ casting_mails_test: false }),
      })
      if (!cleared.ok) console.error('Casting emails: could not clear the test:', cleared.status)
    }
  }
  await runTests()

  let events: EventRow[]
  try {
    events = await read<EventRow[]>(
      `/rest/v1/events?casting_mails_auto=is.true&status=eq.published&select=${EVENT_FIELDS}`
    )
  } catch (error) {
    console.error(error)
    await tellBoard('Casting-mejlen kunde inte kontrolleras', message(error))
    return
  }

  // One event or email failing must not stop the others
  for (const event of events) {
    try {
      const rows = await read<MailRow[]>(
        `/rest/v1/casting_news_mails?event_id=eq.${event.id}&select=*`
      )
      const states = Object.fromEntries(rows.map((row) => [row.kind, row]))
      const dates = {
        status: event.status,
        revealDate: event.reveal_date,
        start: event.casting_call_start,
        deadline: event.casting_call_deadline,
      }

      for (const kind of dueKinds(dates, states, today)) {
        const row = states[kind] as MailRow | undefined
        const name = `${KIND_NAMES[kind]} (${event.title})`
        try {
          const content = contentFor(event, kind, row)
          const sentHashes = row?.sent_hashes ?? []
          const remaining = (await castingList(apiKey, audienceId)).filter(
            (r) => !sentHashes.includes(r.hash)
          )
          if (remaining.length === 0) continue

          const { sent, error } = await deliver({
            db,
            apiKey,
            resendKey,
            eventId: event.id,
            kind,
            content,
            remaining,
            sentHashes,
          })
          if (error) {
            await tellBoard(`Fel vid utskick: ${name}`, `${error}\nNytt försök görs i morgon.`)
            continue
          }
          await db(
            `/rest/v1/todos?event_id=eq.${event.id}&source=eq.${
              {
                open: 'casting_mail',
                reminder: 'casting_mail_reminder',
                closed: 'casting_mail_closed',
              }[kind]
            }`,
            { method: 'PATCH', body: JSON.stringify({ is_done: true }) }
          )
          await tellBoard(`Skickat: ${name}`, `Mejlet skickades till ${sent} personer.`)
        } catch (error) {
          console.error(error)
          await recordSendError(db, event.id, kind, message(error))
          await tellBoard(`Fel vid utskick: ${name}`, message(error))
        }
      }
    } catch (error) {
      console.error(error)
      await tellBoard(`Casting-mejlen kunde inte kontrolleras: ${event.title}`, message(error))
    }
  }
}

export default async () => {
  const today = todayInSweden()
  // Separate, so a problem with one never stops the other
  for (const run of [runCastingSchedule, runTodoReminders]) {
    try {
      await run(process.env, today)
    } catch (error) {
      console.error(error)
    }
  }
}

// 08:00 UTC, after the database has updated event statuses at 05:00
export const config = { schedule: '0 8 * * *' }
