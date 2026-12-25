import type { Config } from '@netlify/edge-functions'
import {
  CASTING_NEWS_KINDS,
  type CastingNewsContent,
  type CastingNewsKind,
  type MailLanguage,
} from './_shared/castingNewsHtml.ts'
import {
  castingEmail,
  castingList,
  deliver,
  resend,
  rowPath,
  type Db,
} from './_shared/castingSend.ts'

interface Body {
  mode: 'info' | 'test' | 'send'
  eventId: string
  kind: CastingNewsKind
  content?: CastingNewsContent
  testLanguage?: MailLanguage
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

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
    const db: Db = (path, init = {}) =>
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

    if (mode === 'test') {
      const res = await resend(
        resendKey,
        '/emails',
        castingEmail(user.email, testLanguage ?? 'both', kind, content!, apiKey)
      )
      if (!res.ok) return json({ error: 'Testmejlet kunde inte skickas.' }, 502)
      return json({ sentTo: user.email })
    }

    const rowRes = await db(`${rowPath(eventId, kind)}&select=sent_hashes`)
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

    const { sent, error } = await deliver({
      db,
      apiKey,
      resendKey,
      eventId,
      kind,
      content: content!,
      remaining,
      sentHashes,
    })
    if (error) return json({ error: `${error} Tryck Skicka igen senare.` }, 502)
    return json({ sent })
  } catch (error) {
    console.error(error)
    return json({ error: error instanceof Error ? error.message : 'Internt serverfel.' }, 500)
  }
}

export const config: Config = {
  path: '/api/send-casting-news',
}
