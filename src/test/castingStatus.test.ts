import { describe, expect, it } from 'vitest'
import { isCastingUpcoming, todayIso } from '@/lib/castingStatus'

describe('isCastingUpcoming', () => {
  it('is upcoming only when the start date is after today', () => {
    expect(isCastingUpcoming('2027-01-10', '2027-01-09')).toBe(true)
    expect(isCastingUpcoming('2027-01-10', '2027-01-10')).toBe(false)
    expect(isCastingUpcoming('2027-01-10', '2027-02-01')).toBe(false)
  })
  it('is open when there is no start date', () => {
    expect(isCastingUpcoming(null)).toBe(false)
    expect(isCastingUpcoming('')).toBe(false)
  })
  it('formats today as YYYY-MM-DD', () => {
    expect(todayIso(new Date(2027, 0, 5))).toBe('2027-01-05')
  })
})
