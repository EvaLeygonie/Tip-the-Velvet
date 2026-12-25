// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  dueKinds,
  problemKinds,
  sendWindow,
  type CastingDates,
} from '../../netlify/edge-functions/_shared/castingSchedule'
import { runCastingSchedule } from '../../netlify/functions/casting-news-daily.mts'

const event: CastingDates = {
  status: 'published',
  revealDate: '2026-12-25',
  start: '2027-01-02',
  deadline: '2027-02-15',
}

describe('casting email schedule', () => {
  it('sends each email on its day, once', () => {
    expect(dueKinds(event, {}, '2027-01-01')).toEqual([])
    expect(dueKinds(event, {}, '2027-01-02')).toEqual(['open'])
    const opened = { open: { sent_at: '2027-01-02T08:00:00Z' } }
    expect(dueKinds(event, opened, '2027-01-03')).toEqual([])
    expect(dueKinds(event, opened, '2027-02-08')).toEqual(['reminder'])
    expect(dueKinds(event, opened, '2027-02-16')).toEqual(['closed'])
    expect(dueKinds(event, opened, '2027-03-01')).toEqual([])
  })

  it('retries a send that stopped part-way', () => {
    const states = { open: { sent_at: '2027-01-02T08:00:00Z', send_error: 'stopped' } }
    expect(dueKinds(event, states, '2027-01-03')).toEqual(['open'])
  })

  it('sends nothing for a draft or an unrevealed theme', () => {
    expect(dueKinds({ ...event, status: 'draft' }, {}, '2027-01-02')).toEqual([])
    expect(dueKinds({ ...event, revealDate: '2027-01-05' }, {}, '2027-01-02')).toEqual([])
  })

  it('never reminds before or on the opening day', () => {
    expect(sendWindow('reminder', { start: '2027-01-02', deadline: '2027-01-05' })).toEqual({
      from: '2027-01-03',
      to: '2027-01-04',
    })
    expect(sendWindow('reminder', { start: '2027-01-02', deadline: '2027-01-03' })).toBe(null)
  })

  it('reports failures and emails that are past their day', () => {
    expect(problemKinds(event, {}, '2027-01-02')).toEqual([])
    expect(problemKinds(event, {}, '2027-01-03')).toEqual([{ kind: 'open', error: null }])
  })
})

const env = {
  VITE_SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  MAILCHIMP_API_KEY: 'key-us1',
  MAILCHIMP_AUDIENCE_ID: 'aud',
  RESEND_API_KEY: 're',
}

const eventRow = {
  id: 'e1',
  title: 'Garden',
  status: 'published',
  reveal_date: '2026-12-25',
  casting_call_start: '2027-01-02',
  casting_call_deadline: '2027-02-15',
}

const fakeServices = (batchStatus = 200, testRows: unknown[] = []) => {
  const calls: { url: string; method: string; body: string }[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: String(init.body ?? '') })
    const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
    if (url.includes('casting_mails_test=')) return reply(testRows)
    if (url.includes('/events?')) return reply([eventRow])
    if (url.includes('/casting_news_mails?') && !init.method) return reply([])
    if (url.includes('tag-search')) return reply({ tags: [{ id: 1, name: 'Casting' }] })
    if (url.includes('/segments/'))
      return reply({
        members: [
          { email_address: 'a@x.test', status: 'subscribed', language: 'sv' },
          { email_address: 'b@x.test', status: 'transactional', language: 'en' },
          { email_address: 'c@x.test', status: 'unsubscribed', language: 'en' },
        ],
      })
    if (url.endsWith('/emails/batch')) return reply({}, batchStatus)
    return reply({})
  })
  return calls
}

describe('daily casting job', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the due email, records it and tells the board', async () => {
    const calls = fakeServices()
    await runCastingSchedule(env, '2027-01-02')
    const batch = calls.filter((c) => c.url.endsWith('/emails/batch'))
    expect(batch).toHaveLength(1)
    expect(batch[0].body).toContain('b@x.test')
    expect(batch[0].body).not.toContain('c@x.test')
    expect(calls.some((c) => c.method === 'PATCH' && c.body.includes('sent_hashes'))).toBe(true)
    expect(calls.find((c) => c.url.endsWith('/emails'))?.body).toContain('Skickat')
  })

  it('notes a failed send and tells the board', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const calls = fakeServices(429)
    await runCastingSchedule(env, '2027-01-02')
    expect(calls.some((c) => c.method === 'PATCH' && c.body.includes('dagsgränsen'))).toBe(true)
    expect(calls.find((c) => c.url.endsWith('/emails'))?.body).toContain('Fel vid utskick')
  })

  it('sends a test to the board only and clears the request', async () => {
    const calls = fakeServices(200, [eventRow])
    await runCastingSchedule(env, '2026-12-28')
    const batches = calls.filter((c) => c.url.endsWith('/emails/batch'))
    expect(batches).toHaveLength(1)
    expect(batches[0].body).toContain('velvet.gbg@gmail.com')
    expect(batches[0].body).not.toContain('a@x.test')
    expect(calls.some((c) => c.body.includes('sent_hashes'))).toBe(false)
    expect(calls.some((c) => c.body === '{"casting_mails_test":false}')).toBe(true)
  })

  it('does nothing when a setting is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const calls = fakeServices()
    await runCastingSchedule({ ...env, SUPABASE_SERVICE_ROLE_KEY: undefined }, '2027-01-02')
    expect(calls).toHaveLength(0)
  })
})
