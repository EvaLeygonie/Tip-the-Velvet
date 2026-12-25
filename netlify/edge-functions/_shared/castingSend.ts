// Sends one casting call email to everyone on the list who hasn't had it. Used by the send button
// and by the daily job.
import { createHash } from 'node:crypto'
import {
  mailLanguageFor,
  renderCastingNews,
  type CastingNewsContent,
  type CastingNewsKind,
  type MailLanguage,
} from './castingNewsHtml.ts'
import { unsubscribeUrl } from './unsubscribeLink.ts'

export interface Recipient {
  email: string
  language: MailLanguage
  hash: string
}

// A request to the Supabase REST API, as whoever is sending
export type Db = (path: string, init?: RequestInit) => Promise<Response>

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

// Everyone in Mailchimp with the Casting tag who is subscribed or non-subscribed (casting news only)
export const castingList = async (apiKey: string, audienceId: string): Promise<Recipient[]> => {
  const base = `https://${apiKey.split('-')[1]}.api.mailchimp.com/3.0/lists/${audienceId}`
  const get = async (path: string) => {
    const res = await fetch(`${base}${path}`, {
      headers: { Authorization: `Basic ${btoa(`anyuser:${apiKey}`)}` },
    })
    if (!res.ok) throw new Error('Kunde inte hämta listan från Mailchimp.')
    return res.json()
  }

  const { tags } = (await get('/tag-search?name=Casting')) as {
    tags: { id: number; name: string }[]
  }
  const tag = tags.find((t) => t.name === 'Casting')
  if (!tag) return []

  const recipients: Recipient[] = []
  for (let offset = 0; ; offset += 1000) {
    const { members } = (await get(
      `/segments/${tag.id}/members?count=1000&offset=${offset}&include_transactional=true&fields=members.email_address,members.status,members.language`
    )) as { members: { email_address: string; status: string; language?: string }[] }
    for (const m of members) {
      if (m.status !== 'subscribed' && m.status !== 'transactional') continue
      recipients.push({
        email: m.email_address,
        language: mailLanguageFor(m.language),
        hash: sha256(m.email_address.toLowerCase()),
      })
    }
    if (members.length < 1000) return recipients
  }
}

export const castingEmail = (
  to: string,
  language: MailLanguage,
  kind: CastingNewsKind,
  content: CastingNewsContent,
  apiKey: string
) => {
  const unsubscribe = unsubscribeUrl(to, apiKey)
  return {
    from: 'Tip the Velvet <info@tipthevelvet.nu>',
    to: [to],
    reply_to: 'velvet.gbg@gmail.com',
    ...renderCastingNews(content, kind, language, unsubscribe),
    headers: {
      'List-Unsubscribe': `<${unsubscribe}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }
}

export const resend = (key: string, path: string, body: unknown, idempotencyKey?: string) =>
  fetch(`https://api.resend.com${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    body: JSON.stringify(body),
  })

export const rowPath = (eventId: string, kind: CastingNewsKind) =>
  `/rest/v1/casting_news_mails?event_id=eq.${eventId}&kind=eq.${kind}`

// Kept apart from the rest of the row's updates, so that recording a send never depends on it
export const recordSendError = async (
  db: Db,
  eventId: string,
  kind: CastingNewsKind,
  message: string | null
) => {
  const res = await db(rowPath(eventId, kind), {
    method: 'PATCH',
    body: JSON.stringify({ send_error: message }),
  })
  if (!res.ok) console.error('Could not record the send status:', res.status)
}

interface Delivery {
  db: Db
  apiKey: string
  resendKey: string
  eventId: string
  kind: CastingNewsKind
  content: CastingNewsContent
  remaining: Recipient[]
  sentHashes: string[]
}

export const deliver = async ({
  db,
  apiKey,
  resendKey,
  eventId,
  kind,
  content,
  remaining,
  sentHashes,
}: Delivery): Promise<{ sent: number; error: string | null }> => {
  // Save the text before anything goes out, so a database problem stops the send
  const saved = await db('/rest/v1/casting_news_mails', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({
      event_id: eventId,
      kind,
      subject_sv: content.subjectSv,
      subject_eng: content.subjectEng,
      body_sv: content.bodySv,
      body_eng: content.bodyEng,
    }),
  })
  if (!saved.ok) return { sent: 0, error: 'Kunde inte spara i databasen.' }

  const hashes = [...sentHashes]
  let sent = 0
  // Resend takes at most 100 emails per call
  for (let i = 0; i < remaining.length; i += 100) {
    const chunk = remaining.slice(i, i + 100)
    const res = await resend(
      resendKey,
      '/emails/batch',
      chunk.map((r) => castingEmail(r.email, r.language, kind, content, apiKey)),
      `casting-${eventId}-${kind}-${sha256(chunk.map((r) => r.hash).join())}`
    )
    if (!res.ok) {
      console.error('Resend batch failed:', res.status, await res.text())
      const error = `${sent} av ${remaining.length} skickades. Resten stoppades av Resend (dagsgränsen?).`
      await recordSendError(db, eventId, kind, error)
      return { sent, error }
    }
    sent += chunk.length
    hashes.push(...chunk.map((r) => r.hash))
    const marked = await db(rowPath(eventId, kind), {
      method: 'PATCH',
      body: JSON.stringify({ sent_at: new Date().toISOString(), sent_hashes: hashes }),
    })
    if (!marked.ok) console.error('Could not record the send:', marked.status)
  }
  await recordSendError(db, eventId, kind, null)
  return { sent, error: null }
}
