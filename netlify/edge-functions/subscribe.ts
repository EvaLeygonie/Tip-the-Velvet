import type { Config } from '@netlify/edge-functions'
import { renderEmailHtml } from './_shared/emailLayout.ts'
import { addToList } from './_shared/mailchimp.ts'

interface ResendError {
  message?: string
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  try {
    const body = (await req.json()) as {
      email?: string
      language?: string
      list?: string
      quiet?: boolean
    }
    const email = body.email?.trim()
    const { language, quiet } = body
    const list = body.list === 'casting' ? 'casting' : 'newsletter'

    if (!email) {
      return new Response(JSON.stringify({ error: 'E-postadress krävs.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const API_KEY = Deno.env.get('MAILCHIMP_API_KEY')
    const AUDIENCE_ID = Deno.env.get('MAILCHIMP_AUDIENCE_ID')

    if (!API_KEY?.includes('-') || !AUDIENCE_ID) {
      return new Response(JSON.stringify({ error: 'Serverkonfigurationsfel.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const result = await addToList(API_KEY, AUDIENCE_ID, email, list, language)
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })

    if (result === 'confirm_needed') return json({ success: true, confirmNeeded: true })
    if (result === 'already_on_list') {
      // For casting news the answer is the same as for a new address, so the form can't be used
      // to find out who is on the list
      return list === 'casting'
        ? json({ success: true })
        : json({ error: 'already_subscribed' }, 400)
    }
    // quiet: the casting form already sends its own confirmation email
    if (quiet) return json({ success: true })

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

    if (!RESEND_API_KEY) {
      console.warn('Resend API-nyckel saknas. Hoppar över mailutskick.')
      return new Response(JSON.stringify({ success: true, mailSent: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const isSv = language === 'sv'
    let subject = isSv
      ? 'Du är nu prenumerant på vårt nyhetsbrev! ✦'
      : 'You are now subscribed to our newsletter! ✦'

    let bodyHtml = isSv
      ? `
                  <p style="margin-bottom: 20px;">Tack för att du prenumererar på <strong>Tip the Velvet</strong>s nyhetsbrev. Vad roligt att du vill få uppdateringar om event och annat roligt från oss!</p>
                  <p style="margin-bottom: 20px;">Du kan alltid avsluta din prenumeration via "avregistrera"-länken i kommande mail.</p>
                `
      : `
                  <p style="margin-bottom: 20px;">Thank you for subscribing to <strong>Tip the Velvet</strong>'s newsletter. We're excited to have you on board!</p>
                  <p style="margin-bottom: 20px;">You can always unsubscribe by clicking the "unsubscribe" link in the emails you receive.</p>
                `

    if (list === 'casting') {
      subject = isSv ? 'Du står på listan för casting calls ✦' : "You're on the casting call list ✦"
      bodyHtml = isSv
        ? `
                  <p style="margin-bottom: 20px;">Vi mejlar dig när <strong>Tip the Velvet</strong> öppnar nästa casting call.</p>
                  <p style="margin-bottom: 20px;">Du kan alltid avregistrera dig via länken i kommande mail.</p>
                `
        : `
                  <p style="margin-bottom: 20px;">We'll email you when <strong>Tip the Velvet</strong> opens the next casting call.</p>
                  <p style="margin-bottom: 20px;">You can always unsubscribe via the link in the emails you receive.</p>
                `
    }

    const htmlContent = renderEmailHtml({
      subject,
      greetingHtml: isSv ? `Hej!` : `Hi!`,
      bodyHtml,
      isSv,
    })

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Tip the Velvet <no-reply@tipthevelvet.nu>',
        to: [email],
        reply_to: 'velvet.gbg@gmail.com',
        subject: subject,
        html: htmlContent,
      }),
    })

    if (!resendResponse.ok) {
      const resendData = (await resendResponse.json()) as ResendError
      console.error('Resend misslyckades:', resendData.message)
      return new Response(JSON.stringify({ success: true, mailSent: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true, mailSent: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Internt serverfel.'
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

export const config: Config = {
  path: '/api/subscribe',
}
