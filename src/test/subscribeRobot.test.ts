// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest'

// Loaded by path at run time, so the app's type check doesn't pull in Deno code
const functionPath = '../../netlify/edge-functions/subscribe'
const { default: subscribe } = await import(/* @vite-ignore */ functionPath)

const env: Record<string, string> = {
  MAILCHIMP_API_KEY: 'key-us1',
  MAILCHIMP_AUDIENCE_ID: 'aud',
  TURNSTILE_SECRET_KEY: 'secret',
}

const post = async (body: Record<string, unknown>, human = false) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: human })))
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } })
  vi.stubGlobal('fetch', fetchMock)
  const res = await subscribe(
    new Request('https://x.test/api/subscribe', {
      method: 'POST',
      body: JSON.stringify({ email: 'a@x.test', ...body }),
    })
  )
  return { status: res.status, data: await res.json(), calls: fetchMock.mock.calls.length }
}

afterEach(() => vi.unstubAllGlobals())

describe('signup bot protection', () => {
  it('silently drops a form with the trap field filled in', async () => {
    const result = await post({ trap: 'spam' })
    expect(result).toEqual({ status: 200, data: { success: true }, calls: 0 })
  })

  it('refuses a signup without a passed robot check', async () => {
    expect((await post({})).calls).toBe(0)
    const result = await post({ token: 'bad' })
    expect(result.status).toBe(400)
    // Only Cloudflare was asked, Mailchimp never
    expect(result.calls).toBe(1)
  })
})
