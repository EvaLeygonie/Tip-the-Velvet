// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
// Pulled in by the shared helpers, and needs a browser
vi.mock('heic2any', () => ({ default: vi.fn() }))

import { buildPostText, type PostSources } from '../components/admin/marketing/postText'
import { NEWSLETTER_PRESETS, composeNewsletter, splitPost, toPlainLetters } from '../lib/newsletter'
import { toBoldSerif, toDoubleStruck, toSmallCaps } from '../lib/utils'
import { POST_SCHEDULE } from '../lib/marketingSchedule'

const sources = {
  event: {
    id: '1',
    title: 'Garden of Rebirth',
    slug: 'garden',
    descriptionSv: 'En trädgård.',
    descriptionEng: 'A garden.',
    location: 'Gothenburg',
    eventStart: '2027-05-15T19:00:00',
    ticketUrl: 'https://tickets.test',
    ticketReleaseDate: null,
    hashtags: '#tipthevelvet',
    castingCallStart: '2027-01-02',
    castingCallDeadline: '2027-02-15',
    photographer: null,
  },
  performers: [],
  sponsorRows: [],
  entertainers: [],
} as unknown as PostSources

describe('newsletter', () => {
  it('can split every standard post into Swedish and English', () => {
    for (const { type } of POST_SCHEDULE) {
      const parts = splitPost(buildPostText(type, sources), sources.event.title)
      expect(parts, type).not.toBeNull()
      expect(parts!.sv, type).not.toContain('🇬🇧')
      expect(parts!.sv + parts!.eng, type).not.toContain('#tipthevelvet')
    }
  })

  it('turns fancy letters back into ordinary ones', () => {
    expect(toPlainLetters(toBoldSerif('One week'))).toBe('One week')
    expect(toPlainLetters(toDoubleStruck('Tickets'))).toBe('Tickets')
    expect(toPlainLetters(`x ${toSmallCaps('garden')}`)).toBe('X garden')
  })

  it("keeps the title's own capitals", () => {
    const parts = splitPost(buildPostText('save_the_date', sources), sources.event.title)!
    expect(parts.eng).toContain('Garden of Rebirth')
  })

  it('puts Swedish first, then English, with the ticket link in both', () => {
    const block = splitPost(buildPostText('save_the_date', sources), sources.event.title)!
    const { text } = composeNewsletter(
      {
        title: 'Garden of Rebirth',
        dateSv: '15 maj 2027',
        dateEng: '15 May 2027',
        location: 'Gothenburg',
        ticketUrl: 'https://tickets.test',
      },
      [block]
    )
    expect(text.indexOf('En trädgård.')).toBeLessThan(text.indexOf('A garden.'))
    expect(text.match(/https:\/\/tickets\.test/g)).toHaveLength(2)
  })

  it('only uses blocks that exist', () => {
    const known = [...POST_SCHEDULE.map((p) => p.type as string), 'host_headliners']
    for (const preset of NEWSLETTER_PRESETS) {
      for (const block of preset.blocks) expect(known).toContain(block)
    }
  })
})
