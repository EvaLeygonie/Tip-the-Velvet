import type { Config } from '@netlify/edge-functions'
import { createHash } from 'node:crypto'
import { isValidSignature } from './_shared/unsubscribeLink.ts'

const page = (content: string, status = 200) =>
  new Response(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Tip the Velvet</title></head>
<body style="background:#0d0a0a;color:#e2dada;font-family:Helvetica,Arial,sans-serif;text-align:center;padding:60px 20px;line-height:1.6">${content}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  )

// Removes the Casting tag only: the person stays on the newsletter if they're on it.
export default async (request: Request): Promise<Response> => {
  const url = new URL(request.url)
  const email = url.searchParams.get('e') ?? ''
  const signature = url.searchParams.get('s') ?? ''
  const apiKey = Deno.env.get('MAILCHIMP_API_KEY')
  const audienceId = Deno.env.get('MAILCHIMP_AUDIENCE_ID')

  if (!apiKey || !audienceId) return page('<p>Något gick fel / Something went wrong.</p>', 500)
  if (!email || !isValidSignature(email, signature, apiKey)) {
    return page('<p>Länken är inte giltig.<br>This link is not valid.</p>', 400)
  }

  // Opening the link only shows a button, because mail scanners open every link in an email
  if (request.method !== 'POST') {
    return page(
      `<p>Sluta få mejl om casting calls?<br>Stop receiving casting call emails?</p>
<form method="post"><button style="background:#d4af37;color:#141111;border:0;border-radius:4px;padding:12px 28px;font-weight:bold;cursor:pointer">Avsluta / Unsubscribe</button></form>`
    )
  }

  const member = createHash('md5').update(email.toLowerCase()).digest('hex')
  const res = await fetch(
    `https://${apiKey.split('-')[1]}.api.mailchimp.com/3.0/lists/${audienceId}/members/${member}/tags`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`anyuser:${apiKey}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ tags: [{ name: 'Casting', status: 'inactive' }] }),
    }
  )
  if (!res.ok) {
    console.error('Could not remove the Casting tag:', res.status)
    return page(
      '<p>Något gick fel, försök igen.<br>Something went wrong, please try again.</p>',
      502
    )
  }
  return page(
    '<p>Klart! Du får inga fler mejl om casting calls.<br>Done! You will not get any more casting call emails.</p>'
  )
}

export const config: Config = {
  path: '/api/casting-unsubscribe',
}
