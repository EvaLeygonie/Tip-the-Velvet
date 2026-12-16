import type { Config } from '@netlify/edge-functions'
import { createHash } from 'node:crypto'
import {
  CASTING_NEWS_KINDS,
  mailLanguageFor,
  renderCastingNews,
  type CastingNewsContent,
  type CastingNewsKind,
  type MailLanguage,
} from './_shared/castingNewsHtml.ts'
import { unsubscribeUrl } from './_shared/unsubscribeLink.ts'

interface Body {
  mode: 'info' | 'test' | 'send'
  eventId: string
  kind: CastingNewsKind
  content?: CastingNewsContent
  testLanguage?: MailLanguage
}

interface Recipient {
  email: string
  language: MailLanguage
  hash: string
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

// Everyone subscribed in Mailchimp who has the Casting tag
const castingList = async (apiKey: string, audienceId: string): Promise<Recipient[]> => {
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
      `/segments/${tag.id}/members?count=1000&offset=${offset}&fields=members.email_address,members.status,members.language`
    )) as { members: { email_address: string; status: string; language?: string }[] }
    for (const m of members) {
      if (m.status !== 'subscribed') continue
      recipients.push({
        email: m.email_address,
        language: mailLanguageFor(m.language),
        hash: sha256(m.email_address.toLowerCase()),
      })
    }
    if (members.length < 1000) return recipients
  }
}

export default async (request: Request): Promise<Response> => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const authorization = request.headers.get('Authorization')
    const supabaseUrl = Deno.env.get('VITE_SUPABASE_URL')
    const anonKey = Deno.env.get('VITE_SUPABASE_ANON_KEY')
    const apiKey = Deno.env.get('MAILCHIMP_API_KEY')
    const audienceId = Deno.env.get('MAILCHIMP_AUDIENCE_ID')
    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!supabaseUrl || !anonKey || !apiKey?.includes('-') || !audienceId || !resendKey) {
      return json({ error: 'Serverkonfigurationsfel.' }, 500)
    }

    // The database is queried as the person asking, so its own rules apply
    const db = (path: string, init: RequestInit = {}) =>
      fetch(`${supabaseUrl}${path}`, {
        ...init,
        headers: {
          apikey: anonKey,
          Authorization: authorization ?? '',
          'Content-Type': 'application/json',
          ...init.headers,
        },
      })

    // Only an admin on the approved list may send to the whole list
    if (!authorization) return json({ error: 'Du måste vara inloggad som admin.' }, 401)
    const adminRes = await db('/rest/v1/rpc/is_admin', { method: 'POST', body: '{}' })
    const userRes = await db('/auth/v1/user')
    if (!adminRes.ok || (await adminRes.json()) !== true || !userRes.ok) {
      return json({ error: 'Du måste vara inloggad som admin.' }, 401)
    }
    const user = (await userRes.json()) as { email: string }

    const { mode, eventId, kind, content, testLanguage } = (await request.json()) as Body
    if (!/^[0-9a-f-]{36}$/.test(eventId ?? '') || !CASTING_NEWS_KINDS.includes(kind)) {
      return json({ error: 'Felaktig förfrågan.' }, 400)
    }
    const hasContent =
      !!content?.subjectSv && !!content.subjectEng && !!content.bodySv && !!content.bodyEng
    if (mode !== 'info' && !hasContent) return json({ error: 'Ämne eller text saknas.' }, 400)

    const email = (to: string, language: MailLanguage) => {
      const unsubscribe = unsubscribeUrl(to, apiKey)
      return {
        from: 'Tip the Velvet <no-reply@tipthevelvet.nu>',
        to: [to],
        reply_to: 'velvet.gbg@gmail.com',
        ...renderCastingNews(content!, kind, language, unsubscribe),
        headers: {
          'List-Unsubscribe': `<${unsubscribe}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }
    }
    const resend = (path: string, body: unknown, idempotencyKey?: string) =>
      fetch(`https://api.resend.com${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
          ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
        },
        body: JSON.stringify(body),
      })

    if (mode === 'test') {
      const res = await resend('/emails', email(user.email, testLanguage ?? 'both'))
      if (!res.ok) return json({ error: 'Testmejlet kunde inte skickas.' }, 502)
      return json({ sentTo: user.email })
    }

    const rowPath = `/rest/v1/casting_news_mails?event_id=eq.${eventId}&kind=eq.${kind}`
    const rowRes = await db(`${rowPath}&select=sent_hashes`)
    if (!rowRes.ok) return json({ error: 'Kunde inte läsa från databasen.' }, 500)
    const sentHashes = ((await rowRes.json()) as { sent_hashes: string[] }[])[0]?.sent_hashes ?? []

    const list = await castingList(apiKey, audienceId)
    const remaining = list.filter((r) => !sentHashes.includes(r.hash))

    if (mode === 'info') {
      const count = (language: MailLanguage) => list.filter((r) => r.language === language).length
      return json({
        total: list.length,
        remaining: remaining.length,
        languages: { sv: count('sv'), en: count('en'), both: count('both') },
      })
    }
    if (mode !== 'send') return json({ error: 'Felaktig förfrågan.' }, 400)
    if (remaining.length === 0) return json({ error: 'Alla på listan har redan fått mejlet.' }, 400)

    // Save the text before anything goes out, so a database problem stops the send
    const saved = await db('/rest/v1/casting_news_mails', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        event_id: eventId,
        kind,
        subject_sv: content!.subjectSv,
        subject_eng: content!.subjectEng,
        body_sv: content!.bodySv,
        body_eng: content!.bodyEng,
      }),
    })
    if (!saved.ok) return json({ error: 'Kunde inte spara i databasen.' }, 500)

    let sent = 0
    // Resend takes at most 100 emails per call
    for (let i = 0; i < remaining.length; i += 100) {
      const chunk = remaining.slice(i, i + 100)
      const res = await resend(
        '/emails/batch',
        chunk.map((r) => email(r.email, r.language)),
        `casting-${eventId}-${kind}-${sha256(chunk.map((r) => r.hash).join())}`
      )
      if (!res.ok) {
        console.error('Resend batch failed:', res.status, await res.text())
        return json(
          {
            error: `${sent} av ${remaining.length} skickades. Resten stoppades av Resend (dagsgränsen?). Tryck Skicka igen senare.`,
          },
          502
        )
      }
      sent += chunk.length
      sentHashes.push(...chunk.map((r) => r.hash))
      const marked = await db(rowPath, {
        method: 'PATCH',
        body: JSON.stringify({ sent_at: new Date().toISOString(), sent_hashes: sentHashes }),
      })
      if (!marked.ok) console.error('Could not record the send:', marked.status)
    }
    return json({ sent })
  } catch (error) {
    console.error(error)
    return json({ error: error instanceof Error ? error.message : 'Internt serverfel.' }, 500)
  }
}

export const config: Config = {
  path: '/api/send-casting-news',
}
