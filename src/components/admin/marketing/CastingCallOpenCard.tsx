import { toBoldSerif, formatSocialDateLine, formatEventDateVenueLine } from '@/lib/utils'
import type { EventMarketingData } from '@/services/eventService'

export const buildCastingCallOpenText = (event: EventMarketingData): string => {
  const start = event.castingCallStart
  const deadline = event.castingCallDeadline
  const date = (value: string, lang: 'sv' | 'eng') => formatSocialDateLine(value, lang)
  const periodSv =
    start && deadline
      ? `mellan den ${date(start, 'sv')} och den ${date(deadline, 'sv')}!`
      : deadline
        ? `senast den ${date(deadline, 'sv')}!`
        : 'deadline meddelas snart!'
  const periodEng =
    start && deadline
      ? `between ${date(start, 'eng')} and ${date(deadline, 'eng')}!`
      : deadline
        ? `by ${date(deadline, 'eng')}!`
        : 'deadline to be announced!'
  const dateVenue = formatEventDateVenueLine(event.eventStart, event.location, 'eng')
  const hashtagsSection = ['#CastingCallOpen', event.hashtags?.trim()].filter(Boolean).join(' ')

  return [
    `🇸🇪 ${toBoldSerif('Casting call!')}🌟\n\nVill ni uppträda på vårt nästa event kan ni skicka in er ansökan via formuläret i länken nedan, ${periodSv}`,
    `🇬🇧 ${toBoldSerif('Casting call!')} 🌟\n\nIf you want to perform at our next event, send in your application via the form in the link below, ${periodEng}`,
    dateVenue,
    `🔗 http://tipthevelvet.nu\n🔥 ${toBoldSerif('Casting:')} http://tipthevelvet.nu/casting-call`,
    hashtagsSection,
  ]
    .filter(Boolean)
    .join('\n\n')
}
