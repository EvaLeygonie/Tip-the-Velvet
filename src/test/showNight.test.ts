import { describe, expect, it, vi } from 'vitest'
import { missingDoorCodes, thankYouText } from '@/lib/showNight'
import { plannedReminders } from '@/lib/eventReminders'
import { runTodoReminders } from '../../netlify/edge-functions/_shared/todoReminders.ts'

describe('missingDoorCodes', () => {
  const event = { id: 'e', title: 'Garden', event_start: '2027-05-15T19:00:00Z', door_code: null }

  it('warns only in the last two days, and only without a code', () => {
    expect(missingDoorCodes([event], '2027-05-12')).toEqual([])
    expect(missingDoorCodes([event], '2027-05-13')).toEqual([event])
    expect(missingDoorCodes([{ ...event, door_code: '1' }], '2027-05-13')).toEqual([])
  })
})

describe('plannedReminders', () => {
  const due = (ticket_release_date: string | null) =>
    Object.fromEntries(
      plannedReminders({ event_start: '2027-05-15T17:00:00Z', ticket_release_date }).map((r) => [
        r.stage.key,
        r.due,
      ])
    )

  it('dates each stage from the show', () => {
    expect(due(null)).toEqual({
      tickets: '2027-02-20',
      food: '2027-04-24',
      prints: '2027-05-08',
      decor: '2027-05-08',
      shifts: '2027-05-08',
    })
  })

  it('skips tickets once the release date is set', () => {
    expect(due('2027-03-01')).not.toHaveProperty('tickets')
  })
})

describe('runTodoReminders', () => {
  it('sends one email to the board and marks what it sent', async () => {
    const calls: { url: string; method?: string; body?: string }[] = []
    const show = { title: 'Garden', status: 'published', event_start: '2027-05-15' }
    vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
      calls.push({ url, method: init.method, body: init.body as string })
      const rows = [
        { id: 'a', title: 'Order the food', due_date: '2027-04-24', events: show },
        {
          id: 'b',
          title: 'Old',
          due_date: '2026-01-01',
          events: { ...show, event_start: '2026-01-02' },
        },
      ]
      return Promise.resolve(new Response(JSON.stringify(init.method ? {} : rows)))
    })
    await runTodoReminders(
      { VITE_SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'k', RESEND_API_KEY: 'r' },
      '2027-04-24'
    )
    vi.unstubAllGlobals()

    const mail = JSON.parse(calls.find((c) => c.url.includes('resend'))!.body!)
    expect(mail.to).toEqual(['velvet.gbg@gmail.com'])
    expect(mail.text).toContain('Order the food')
    expect(mail.text).not.toContain('Old')
    expect(calls.find((c) => c.method === 'PATCH')!.url).toContain('id=in.(a)')
  })
})

describe('thankYouText', () => {
  it('lists each name once and skips empty groups', () => {
    const text = thankYouText(
      {
        performers: ['Luna'],
        entertainers: [],
        technicians: [],
        photographers: [],
        stageKittens: [],
        volunteers: ['Sam', 'Sam'],
        organizers: [],
        sponsors: [],
      },
      false
    )
    expect(text).toBe('Performers\nLuna\n\nVolunteers and door\nSam')
  })
})
