import { describe, expect, it, vi } from 'vitest'
import {
  createCostumeResultsPdf,
  createCostumeSignupPdf,
  type EventDocContext,
} from '@/lib/eventDocuments'

vi.mock('heic2any', () => ({ default: vi.fn() }))

const ctx = {
  t: (sv: string) => sv,
  eventTitle: 'Show',
  eventStart: '2027-05-15',
} as unknown as EventDocContext

describe('costume competition print sheets', () => {
  it('puts the 40 sign-up rows on two pages and the results on one', () => {
    expect(createCostumeSignupPdf(ctx).doc.getNumberOfPages()).toBe(2)
    expect(createCostumeResultsPdf(ctx).doc.getNumberOfPages()).toBe(1)
  })
})
