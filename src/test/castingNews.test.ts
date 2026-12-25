// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { buildCastingNews, type CastingNewsEvent } from '../lib/castingNews'
import {
  mailLanguageFor,
  renderCastingNews,
} from '../../netlify/edge-functions/_shared/castingNewsHtml'
import { isValidSignature, sign } from '../../netlify/edge-functions/_shared/unsubscribeLink'

const event: CastingNewsEvent = {
  title: 'Garden of Rebirth',
  subtitle: null,
  location: null,
  eventStart: '2027-05-15T19:00:00',
  castingCallStart: '2027-01-02',
  castingCallDeadline: '2027-02-15',
  castingInfoSv: null,
  castingInfoEng: 'A garden <wakes>.',
}

describe('casting news', () => {
  it('fills in the dates and leaves out what is missing', () => {
    const { bodyEng } = buildCastingNews(event, 'open')
    expect(bodyEng).toContain('Deadline: 15 February 2027')
    expect(bodyEng).toContain('📅 Event date: 15 May 2027')
    expect(bodyEng).not.toContain('📍')
    expect(bodyEng).toContain('A garden <wakes>.')
    expect(bodyEng).not.toContain('null')
  })

  it('picks the language from Mailchimp, both when unknown', () => {
    expect(mailLanguageFor('sv')).toBe('sv')
    expect(mailLanguageFor('de')).toBe('en')
    expect(mailLanguageFor('')).toBe('both')
  })

  it('escapes the text and has no apply button in the closed email', () => {
    const content = buildCastingNews(event, 'open')
    const open = renderCastingNews(content, 'open', 'en', 'https://x.test/u')
    expect(open.html).toContain('A garden &lt;wakes&gt;.')
    expect(open.html).toContain('Apply here')
    expect(open.html).not.toContain('Sök här')
    const closed = renderCastingNews(content, 'closed', 'both', 'https://x.test/u')
    expect(closed.html).not.toContain('Apply here')
    expect(closed.subject).toContain(' / ')
  })

  it('only accepts its own unsubscribe signature', () => {
    const signature = sign('A@example.com', 'key')
    expect(isValidSignature('a@example.com', signature, 'key')).toBe(true)
    expect(isValidSignature('b@example.com', signature, 'key')).toBe(false)
    expect(isValidSignature('a@example.com', 'nope', 'key')).toBe(false)
  })
})
