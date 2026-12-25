// The text of each standard post, filled in from the event. Used by the Posts tab and by the
// newsletter, which is put together from the same posts.
import type {
  AdminEventPerformerRow,
  AdminEventSponsorRow,
  EventMarketingData,
} from '@/services/eventService'
import type { EventEntertainer } from '@/services/entertainerService'
import type { FixedMarketingPostType } from '@/services/marketingService'
import { buildSaveTheDateText } from './SaveTheDateCard'
import { buildArtistsSoonText } from './ArtistsSoonCard'
import { buildFacebookEventText } from './FacebookEventCard'
import { buildCastingCallOpenText } from './CastingCallOpenCard'
import { buildCastingCallReminderText } from './CastingCallReminderCard'
import { buildCastingCallClosedText } from './CastingCallClosedCard'
import { buildTicketCountdownText } from './TicketCountdownCard'
import { buildTicketReleaseText } from './TicketReleaseCard'
import { buildArtistsAllTogetherText } from './ArtistsAllTogetherCard'
import { buildVolunteersNeededText } from './VolunteersNeededCard'
import { buildPinterestBoardText } from './PinterestBoardCard'
import { buildSponsorsSalesTableText } from './SponsorsSalesTableCard'
import { buildContestText } from './ContestCard'
import { buildPhotoCornerText } from './PhotoCornerCard'
import { buildVenueRulesText } from './VenueRulesCard'
import { buildEveningScheduleText } from './EveningScheduleCard'
import { buildOneWeekLeftText } from './OneWeekLeftCard'
import { buildShareLikeInviteText } from './ShareLikeInviteCard'
import { buildEveningScheduleReminderText } from './EveningScheduleReminderCard'
import { buildLetsGoText } from './LetsGoCard'
import { buildThankYouText } from './ThankYouCard'
import { buildPhotosSharedText } from './PhotosSharedCard'
import { buildEvaluationText } from './EvaluationCard'

export interface PostSources {
  event: EventMarketingData
  performers: AdminEventPerformerRow[]
  sponsorRows: AdminEventSponsorRow[]
  entertainers: EventEntertainer[]
}

const ROLE_REVEAL_PRIORITY: Record<AdminEventPerformerRow['lineup_role'], number> = {
  host: 0,
  headliner: 1,
  performer: 2,
}

// reveal_date is the actual control lever — set one and that artist moves to exactly where
// it belongs chronologically, letting the board choose reveal order directly. Headliner/
// host only act as the *default* ordering for whoever doesn't have a date set yet (a
// dated artist always outranks an undated one, regardless of role).
export const sortArtistsForReveal = (rows: AdminEventPerformerRow[]): AdminEventPerformerRow[] =>
  [...rows].sort((a, b) => {
    if (a.reveal_date && b.reveal_date) return a.reveal_date.localeCompare(b.reveal_date)
    if (a.reveal_date) return -1
    if (b.reveal_date) return 1
    return ROLE_REVEAL_PRIORITY[a.lineup_role] - ROLE_REVEAL_PRIORITY[b.lineup_role]
  })

const EVENT_ONLY: Partial<Record<FixedMarketingPostType, (event: EventMarketingData) => string>> = {
  save_the_date: buildSaveTheDateText,
  artists_soon: buildArtistsSoonText,
  facebook_event: buildFacebookEventText,
  casting_call_open: buildCastingCallOpenText,
  casting_call_reminder: buildCastingCallReminderText,
  casting_call_closed: buildCastingCallClosedText,
  ticket_countdown: buildTicketCountdownText,
  ticket_release: buildTicketReleaseText,
  volunteers_needed: buildVolunteersNeededText,
  pinterest_board: buildPinterestBoardText,
  photo_corner: buildPhotoCornerText,
  venue_rules: buildVenueRulesText,
  evening_schedule: buildEveningScheduleText,
  share_like_invite: buildShareLikeInviteText,
  evening_schedule_reminder: buildEveningScheduleReminderText,
  evaluation: buildEvaluationText,
  photos_shared: buildPhotosSharedText,
}

export const eventPageUrl = (slug: string) => `https://tipthevelvet.nu/events/event/${slug}`

export const eventLinkLine = (slug: string) => `🔗 Event: ${eventPageUrl(slug)}`

// The link goes just above the hashtags, which stay last
export const withEventLink = (text: string, slug: string | null | undefined): string => {
  if (!text || !slug) return text
  const paragraphs = text.split('\n\n')
  const last = paragraphs[paragraphs.length - 1].trim()
  const at = /^(#\S+\s*)+$/.test(last) ? paragraphs.length - 1 : paragraphs.length
  paragraphs.splice(at, 0, eventLinkLine(slug))
  return paragraphs.join('\n\n')
}

const buildTemplateText = (
  type: FixedMarketingPostType,
  { event, performers, sponsorRows, entertainers }: PostSources
): string => {
  const artists = sortArtistsForReveal(performers)
  switch (type) {
    case 'artists_all_together':
      return buildArtistsAllTogetherText(event, artists)
    case 'sponsors_sales_table':
      return buildSponsorsSalesTableText(event, sponsorRows)
    case 'contest':
      return buildContestText(event, sponsorRows)
    case 'one_week_left':
      return buildOneWeekLeftText(event, artists)
    case 'thank_you':
      return buildThankYouText(event, artists, entertainers, sponsorRows)
    case 'lets_go':
      return buildLetsGoText(event, artists, sponsorRows)
    default:
      return EVENT_ONLY[type]?.(event) ?? ''
  }
}

export const buildPostText = (type: FixedMarketingPostType, sources: PostSources): string =>
  withEventLink(buildTemplateText(type, sources), sources.event.slug)
