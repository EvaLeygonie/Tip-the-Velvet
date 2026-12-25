import { toBoldSerif, formatSocialDateLine, formatEventDateVenueLine } from '@/lib/utils'
import type { EventMarketingData } from '@/services/eventService'

export const buildCastingCallReminderText = (event: EventMarketingData): string => {
  const deadlineSv = event.castingCallDeadline
    ? `Deadline är den ${formatSocialDateLine(event.castingCallDeadline, 'sv')}.`
    : ''
  const deadlineEng = event.castingCallDeadline
    ? `Deadline is on ${formatSocialDateLine(event.castingCallDeadline, 'eng')}.`
    : ''
  const dateVenue = formatEventDateVenueLine(event.eventStart, event.location, 'eng')
  const hashtagsSection = ['#CastingCallOpen', event.hashtags?.trim()].filter(Boolean).join(' ')

  return [
    `🇸🇪 ${toBoldSerif('En vecka kvar!')} ⏳\n\nOm en vecka stänger vårt casting call! Vill du stå på vår scen är det dags att skicka in din ansökan via formuläret i länken nedan. ${deadlineSv}`.trim(),
    `🇬🇧 ${toBoldSerif('One week left!')} ⏳\n\nOur casting call closes in one week! If you want to be on our stage, now is the time to send us your application via the form in the link below. ${deadlineEng}`.trim(),
    dateVenue,
    `🔗 http://tipthevelvet.nu\n🔥 ${toBoldSerif('Casting:')} http://tipthevelvet.nu/casting-call`,
    hashtagsSection,
  ]
    .filter(Boolean)
    .join('\n\n')
}
