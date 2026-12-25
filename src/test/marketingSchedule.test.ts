import { describe, it, expect } from 'vitest'
import {
  POST_SCHEDULE,
  computeScheduledDate,
  toLocalIsoDate,
  type PostScheduleItem,
} from '../lib/marketingSchedule'

const item = (type: string) => POST_SCHEDULE.find((i) => i.type === type) as PostScheduleItem
const iso = (d: Date | null) => (d ? toLocalIsoDate(d) : null)
const event = { eventStart: '2027-05-15T17:00:00Z', revealDate: '2026-12-25' }

describe('computeScheduledDate', () => {
  it('follows the reveal date for the early posts', () => {
    expect(iso(computeScheduledDate(item('save_the_date'), event))).toBe('2026-12-25')
    expect(iso(computeScheduledDate(item('facebook_event'), event))).toBe('2027-01-08')
    expect(iso(computeScheduledDate(item('casting_call_open'), event))).toBe('2027-01-01')
    expect(iso(computeScheduledDate(item('casting_call_closed'), event))).toBe('2027-02-12')
  })

  it('uses the casting dates from the event when they are set', () => {
    const withDates = {
      ...event,
      castingCallStart: '2027-01-02',
      castingCallDeadline: '2027-02-15',
    }
    expect(iso(computeScheduledDate(item('casting_call_open'), withDates))).toBe('2027-01-02')
    expect(iso(computeScheduledDate(item('casting_call_closed'), withDates))).toBe('2027-02-15')
    expect(iso(computeScheduledDate(item('casting_call_reminder'), withDates))).toBe('2027-02-08')
  })

  it('moves with the reveal date', () => {
    const later = { ...event, revealDate: '2027-01-10' }
    expect(iso(computeScheduledDate(item('save_the_date'), later))).toBe('2027-01-10')
  })

  it('keeps later posts on the show date', () => {
    expect(iso(computeScheduledDate(item('one_week_left'), event))).toBe('2027-05-08')
    expect(iso(computeScheduledDate(item('ticket_release'), event))).toBe('2027-02-20')
  })

  it('falls back to the show date when there is no reveal date', () => {
    const noReveal = { ...event, revealDate: null }
    expect(iso(computeScheduledDate(item('save_the_date'), noReveal))).toBe('2026-11-15')
  })

  it('has no date without either', () => {
    expect(
      computeScheduledDate(item('save_the_date'), { eventStart: null, revealDate: null })
    ).toBe(null)
  })
})
