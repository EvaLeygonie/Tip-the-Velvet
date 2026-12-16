import { toSmallCaps, formatEventDateVenueLine } from '@/lib/utils'
import type { EventMarketingData } from '@/services/eventService'

// Matches the org's real "Save the Date" post structure. The one part that can't be
// reproduced exactly is the short thematic teaser line ("Medan cirkusen rullar vidare...")
// — no field holds that bespoke wording, so this falls back to description_sv/eng
// (approximate, not an exact match — worth a manual pass before posting).
export const buildSaveTheDateText = (event: EventMarketingData): string => {
  const dateVenueSv = formatEventDateVenueLine(event.eventStart, event.location, 'sv')
  const dateVenueEng = formatEventDateVenueLine(event.eventStart, event.location, 'eng')
  const hashtagsSection = ['#SaveTheDate', '#ThemeReveal', event.hashtags?.trim()]
    .filter(Boolean)
    .join(' ')

  return [
    `🇸🇪 🔥 SAVE THE DATE 🔥\n\n${toSmallCaps(event.title)}\n${event.descriptionSv ?? ''}\n\n${dateVenueSv}`,
    `🇬🇧 🔥 SAVE THE DATE 🔥\n\n${toSmallCaps(event.title)}\n${event.descriptionEng ?? ''}\n\n${dateVenueEng}`,
    hashtagsSection,
  ]
    .filter(Boolean)
    .join('\n\n')
}
