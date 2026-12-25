import { describe, expect, it, vi } from 'vitest'
import { describeChanges, diffTerms, needsApproval, unansweredChanges } from '@/lib/bookingTerms'
import type { CastingApplicationWithActs } from '@/types/types'

// utils pulls in an image converter that cannot load under jsdom
vi.mock('heic2any', () => ({ default: vi.fn() }))

const app = {
  proposed_fee: 1500,
  requested_fee: 1500,
  needs_travel_costs: true,
  travel_cost_amount: 800,
  needs_accommodation: true,
  casting_application_acts: [
    { id: 'a', act_title: 'Moon', is_selected: true },
    { id: 'b', act_title: 'Sun', is_selected: false },
  ],
} as unknown as CastingApplicationWithActs

const agreed = { fee: 1500, needsTravel: true, travel: 800, needsAccom: true, actIds: ['a'] }

describe('diffTerms', () => {
  it('is empty when nothing changed', () => {
    expect(diffTerms(app, agreed)).toEqual({})
  })

  it('a travel correction does not ask for approval', () => {
    const diff = diffTerms(app, { ...agreed, travel: 912 })
    expect(diff).toEqual({ travel: 912 })
    expect(needsApproval(diff)).toBe(false)
  })

  it('a new fee or act asks for approval', () => {
    const diff = diffTerms(app, { ...agreed, fee: 2800, actIds: ['a', 'b'] })
    expect(diff).toEqual({ fee: 2800, act_ids: ['a', 'b'] })
    expect(needsApproval(diff)).toBe(true)
  })
})

describe('describeChanges', () => {
  it('shows old and new', () => {
    const lines = describeChanges(app, app.casting_application_acts, { fee: 2800 }, false)
    expect(lines).toEqual([{ label: 'Fee', from: '1500 SEK', to: '2800 SEK' }])
  })
})

describe('unansweredChanges', () => {
  const now = new Date('2027-03-20T12:00:00Z').getTime()
  const waiting = (requested_at: string, booking_status = 'confirmed') =>
    ({ booking_status, pending_terms: { fee: 2800, requested_at } }) as never

  it('lists a change only after a week', () => {
    expect(unansweredChanges([waiting('2027-03-14T12:00:00Z')], now)).toEqual([])
    expect(unansweredChanges([waiting('2027-03-13T12:00:00Z')], now)[0].days).toBe(7)
  })

  it('ignores bookings that are no longer confirmed', () => {
    expect(unansweredChanges([waiting('2027-03-01T12:00:00Z', 'cancelled')], now)).toEqual([])
  })
})
