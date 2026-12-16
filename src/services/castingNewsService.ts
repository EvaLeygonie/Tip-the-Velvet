import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { adminEmailHeaders } from '@/services/emailService'
import type {
  CastingNewsContent,
  CastingNewsKind,
  MailLanguage,
} from '../../netlify/edge-functions/_shared/castingNewsHtml.ts'

export interface CastingNewsRecord {
  content: CastingNewsContent | null
  sentAt: string | null
  sentCount: number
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
      },
    ])
  )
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
