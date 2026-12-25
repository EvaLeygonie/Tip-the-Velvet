import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { adminEmailHeaders } from '@/services/emailService'
import type {
  CastingNewsContent,
  CastingNewsKind,
  MailLanguage,
} from '../../netlify/edge-functions/_shared/castingNewsHtml.ts'
import {
  problemKinds,
  todayInSweden,
} from '../../netlify/edge-functions/_shared/castingSchedule.ts'

export interface CastingNewsRecord {
  content: CastingNewsContent | null
  sentAt: string | null
  sentCount: number
  // Set when the last send stopped part-way or failed
  sendError: string | null
}

// Not in the generated database types until they're next regenerated
const db = supabase as unknown as SupabaseClient

interface Row {
  kind: CastingNewsKind
  subject_sv: string | null
  subject_eng: string | null
  body_sv: string | null
  body_eng: string | null
  sent_at: string | null
  sent_hashes: string[]
  send_error?: string | null
}

export const getCastingNews = async (
  eventId: string
): Promise<Partial<Record<CastingNewsKind, CastingNewsRecord>>> => {
  const { data, error } = await db.from('casting_news_mails').select('*').eq('event_id', eventId)
  if (error) throw error
  return Object.fromEntries(
    (data as Row[]).map((row) => [
      row.kind,
      {
        content:
          row.subject_sv && row.subject_eng && row.body_sv && row.body_eng
            ? {
                subjectSv: row.subject_sv,
                subjectEng: row.subject_eng,
                bodySv: row.body_sv,
                bodyEng: row.body_eng,
              }
            : null,
        sentAt: row.sent_at,
        sentCount: row.sent_hashes.length,
        sendError: row.send_error ?? null,
      },
    ])
  )
}

// The "sent" checkbox, for marking an email by hand. Who has already received it is kept either
// way, so sending again never reaches the same person twice.
export const setCastingNewsSent = async (
  eventId: string,
  kind: CastingNewsKind,
  isSent: boolean
): Promise<void> => {
  const { error } = await db
    .from('casting_news_mails')
    .upsert({ event_id: eventId, kind, sent_at: isSent ? new Date().toISOString() : null })
  if (error) throw error
  // Dealt with by hand, so an earlier failure no longer matters. A separate write, so ticking the
  // box works even before the send_error column exists.
  await db
    .from('casting_news_mails')
    .update({ send_error: null })
    .match({ event_id: eventId, kind })
}

// Whether the daily job sends this event's emails by itself. null when the database has no such
// setting yet (docs/casting-mail-auto.sql not run).
export const getCastingAuto = async (eventId: string): Promise<boolean | null> => {
  const { data, error } = await db
    .from('events')
    .select('casting_mails_auto')
    .eq('id', eventId)
    .maybeSingle()
  if (error) return null
  return Boolean((data as { casting_mails_auto?: boolean } | null)?.casting_mails_auto)
}

export const setCastingAuto = async (eventId: string, isAuto: boolean): Promise<void> => {
  const { error } = await db.from('events').update({ casting_mails_auto: isAuto }).eq('id', eventId)
  if (error) throw error
}

// A requested test run (see the daily job). null when the column doesn't exist yet.
export const getCastingTest = async (eventId: string): Promise<boolean | null> => {
  const { data, error } = await db
    .from('events')
    .select('casting_mails_test')
    .eq('id', eventId)
    .maybeSingle()
  if (error) return null
  return Boolean((data as { casting_mails_test?: boolean } | null)?.casting_mails_test)
}

export const setCastingTest = async (eventId: string, isRequested: boolean): Promise<void> => {
  const { error } = await db
    .from('events')
    .update({ casting_mails_test: isRequested })
    .eq('id', eventId)
  if (error) throw error
}

export interface CastingMailProblem {
  eventTitle: string
  kind: CastingNewsKind
  // null when the day has passed without the email going out
  error: string | null
}

// Failed or missed automatic sends, for the dashboard
export const getCastingMailProblems = async (): Promise<CastingMailProblem[]> => {
  const { data: events, error } = await db
    .from('events')
    .select('id, title, status, reveal_date, casting_call_start, casting_call_deadline')
    .eq('casting_mails_auto', true)
    .neq('status', 'archived')
  if (error) throw error
  if (!events.length) return []

  const { data: rows, error: rowsError } = await db
    .from('casting_news_mails')
    .select('*')
    .in(
      'event_id',
      events.map((e) => e.id)
    )
  if (rowsError) throw rowsError

  const today = todayInSweden()
  return events.flatMap((event) => {
    const states = Object.fromEntries(
      (rows as (Row & { event_id: string })[])
        .filter((row) => row.event_id === event.id)
        .map((row) => [row.kind, row])
    )
    const dates = {
      status: event.status,
      revealDate: event.reveal_date,
      start: event.casting_call_start,
      deadline: event.casting_call_deadline,
    }
    return problemKinds(dates, states, today).map((p) => ({ eventTitle: event.title, ...p }))
  })
}

// null goes back to the standard text
export const saveCastingNews = async (
  eventId: string,
  kind: CastingNewsKind,
  content: CastingNewsContent | null
): Promise<void> => {
  const { error } = await db.from('casting_news_mails').upsert({
    event_id: eventId,
    kind,
    subject_sv: content?.subjectSv ?? null,
    subject_eng: content?.subjectEng ?? null,
    body_sv: content?.bodySv ?? null,
    body_eng: content?.bodyEng ?? null,
  })
  if (error) throw error
}

const TODO_SOURCE: Record<CastingNewsKind, string> = {
  open: 'casting_mail',
  reminder: 'casting_mail_reminder',
  closed: 'casting_mail_closed',
}

// Ticks off the dashboard to-do that reminded the board to send this email
export const completeCastingMailTodo = async (
  eventId: string,
  kind: CastingNewsKind
): Promise<void> => {
  const { error } = await supabase
    .from('todos')
    .update({ is_done: true })
    .eq('event_id', eventId)
    .eq('source', TODO_SOURCE[kind])
  if (error) throw error
}

const call = async <T>(body: Record<string, unknown>): Promise<T> => {
  const res = await fetch('/api/send-casting-news', {
    method: 'POST',
    headers: await adminEmailHeaders(),
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`)
  return data as T
}

export const getCastingRecipients = (eventId: string, kind: CastingNewsKind) =>
  call<{ total: number; remaining: number; languages: Record<MailLanguage, number> }>({
    mode: 'info',
    eventId,
    kind,
  })

export const sendCastingTest = (
  eventId: string,
  kind: CastingNewsKind,
  content: CastingNewsContent,
  testLanguage: MailLanguage
) => call<{ sentTo: string }>({ mode: 'test', eventId, kind, content, testLanguage })

export const sendCastingNews = (
  eventId: string,
  kind: CastingNewsKind,
  content: CastingNewsContent
) => call<{ sent: number }>({ mode: 'send', eventId, kind, content })
