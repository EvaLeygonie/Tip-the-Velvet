import type { FixedMarketingPostType } from '@/services/marketingService'

// negative = before event_start, positive = after
export type PostOffset = { unit: 'months' | 'weeks' | 'days'; amount: number }

export interface PostScheduleItem {
  type: FixedMarketingPostType
  offset: PostOffset
  labelSv: string
  labelEng: string
  hasTemplate: boolean
  // The early posts follow the event's Reveal Date (the day the website goes live with the new
  // event) instead of the show date, so they land in the right place however late the reveal is.
  // Used when the event has a reveal date; otherwise the show-date offset above is the fallback.
  revealOffset?: PostOffset
  // The casting posts use the casting call's own dates from the event editor when they are set
  castingDate?: 'start' | 'deadline'
  // Days from that casting date, for posts that go out before or after it
  castingDays?: number
}

// The board's real posting calendar. Host/Headliner/Artist reveals are deliberately not
// listed here — those are event_performers.is_revealed/reveal_date, tracked on the Artists
// section below, not a second parallel checklist entry.
export const POST_SCHEDULE: PostScheduleItem[] = [
  {
    type: 'save_the_date',
    offset: { unit: 'months', amount: -6 },
    revealOffset: { unit: 'days', amount: 0 },
    labelSv: 'Save the Date & temareveal',
    labelEng: 'Save the Date & theme reveal',
    hasTemplate: true,
  },
  {
    type: 'facebook_event',
    offset: { unit: 'months', amount: -5.5 },
    revealOffset: { unit: 'days', amount: 14 },
    labelSv: 'Facebook-event (+ Darkside)',
    labelEng: 'Facebook event (+ Darkside)',
    hasTemplate: true,
  },
  {
    type: 'casting_call_open',
    offset: { unit: 'months', amount: -5 },
    // A week of teasing first, so people have time to take in the theme
    revealOffset: { unit: 'weeks', amount: 1 },
    castingDate: 'start',
    labelSv: 'Casting call öppnar',
    labelEng: 'Casting call opens',
    hasTemplate: true,
  },
  {
    type: 'casting_call_reminder',
    offset: { unit: 'days', amount: -Math.round(3.5 * 30.44 + 7) },
    revealOffset: { unit: 'weeks', amount: 6 },
    castingDate: 'deadline',
    castingDays: -7,
    labelSv: 'Casting call stänger om en vecka',
    labelEng: 'Casting call closes in a week',
    hasTemplate: true,
  },
  {
    type: 'casting_call_closed',
    offset: { unit: 'months', amount: -3.5 },
    // Open for six weeks
    revealOffset: { unit: 'weeks', amount: 7 },
    castingDate: 'deadline',
    labelSv: 'Casting call stänger',
    labelEng: 'Casting call closes',
    hasTemplate: true,
  },
  {
    type: 'ticket_countdown',
    offset: { unit: 'weeks', amount: -13 },
    labelSv: 'Biljettsläpp countdown',
    labelEng: 'Ticket release countdown',
    hasTemplate: true,
  },
  {
    type: 'ticket_release',
    offset: { unit: 'weeks', amount: -12 },
    labelSv: 'Biljettsläpp',
    labelEng: 'Ticket release',
    hasTemplate: true,
  },
  {
    type: 'pinterest_board',
    offset: { unit: 'months', amount: -4.5 },
    revealOffset: { unit: 'weeks', amount: 4 },
    labelSv: 'Pinterest-board',
    labelEng: 'Pinterest board',
    hasTemplate: true,
  },
  {
    type: 'volunteers_needed',
    offset: { unit: 'weeks', amount: -10 },
    labelSv: 'Volontärer sökes',
    labelEng: 'Volunteers needed',
    hasTemplate: true,
  },
  {
    type: 'artists_soon',
    offset: { unit: 'weeks', amount: -7 },
    labelSv: 'Artister släpps snart!',
    labelEng: 'Artists releasing soon!',
    hasTemplate: true,
  },
  {
    type: 'artists_all_together',
    offset: { unit: 'days', amount: -24 },
    labelSv: 'Artisterna, alla tillsammans',
    labelEng: 'Artists, all together',
    hasTemplate: true,
  },
  {
    type: 'sponsors_sales_table',
    offset: { unit: 'weeks', amount: -9 },
    labelSv: 'Sponsorer',
    labelEng: 'Sponsors',
    hasTemplate: false,
  },
  {
    type: 'contest',
    offset: { unit: 'days', amount: -20 },
    labelSv: 'Tävling',
    labelEng: 'Contest',
    hasTemplate: false,
  },
  {
    type: 'photo_corner',
    offset: { unit: 'days', amount: -17 },
    labelSv: 'Photo-hörna',
    labelEng: 'Photo corner',
    hasTemplate: false,
  },
  {
    type: 'share_like_invite',
    offset: { unit: 'days', amount: -12 },
    labelSv: 'Share, like, invite',
    labelEng: 'Share, like, invite',
    hasTemplate: false,
  },
  {
    type: 'evening_schedule',
    offset: { unit: 'days', amount: -10 },
    labelSv: 'Kvällens upplägg',
    labelEng: "Evening's schedule",
    hasTemplate: false,
  },
  {
    type: 'one_week_left',
    offset: { unit: 'weeks', amount: -1 },
    labelSv: 'En vecka kvar',
    labelEng: 'One week left',
    hasTemplate: false,
  },
  {
    type: 'venue_rules',
    offset: { unit: 'days', amount: -4 },
    labelSv: 'Venue-regler',
    labelEng: 'Venue rules',
    hasTemplate: false,
  },
  {
    type: 'evening_schedule_reminder',
    offset: { unit: 'days', amount: -2 },
    labelSv: 'Kvällens upplägg igen',
    labelEng: "Evening's schedule, again",
    hasTemplate: false,
  },
  {
    type: 'lets_go',
    offset: { unit: 'days', amount: 0 },
    labelSv: 'Nu kör vi!',
    labelEng: "Let's go!",
    hasTemplate: false,
  },
  {
    type: 'thank_you',
    offset: { unit: 'days', amount: 2 },
    labelSv: 'Tack!',
    labelEng: 'Thank you!',
    hasTemplate: false,
  },
  {
    type: 'evaluation',
    offset: { unit: 'days', amount: 3 },
    labelSv: 'Utvärdering',
    labelEng: 'Evaluation',
    hasTemplate: false,
  },
  {
    type: 'photos_shared',
    offset: { unit: 'days', amount: 7 },
    labelSv: 'Bilderna är här!',
    labelEng: 'Photos are up!',
    hasTemplate: true,
  },
]

// Calendar-aware for months (so "6 months before Oct 24" lands on ~Apr 24, not a fixed day
// count), plain day math for weeks/days. Half-month amounts (5.5, 3.5, 2.5) are handled by
// splitting into whole months + 15 days.
export const computeSuggestedDate = (eventStart: string, offset: PostOffset): Date => {
  // A bare date ('2026-12-25', like the Reveal Date) gets a midday time so no timezone can move it
  // to the neighbouring day.
  const date = new Date(eventStart.length === 10 ? `${eventStart}T12:00:00` : eventStart)

  if (offset.unit === 'months') {
    const wholeMonths = Math.trunc(offset.amount)
    const isHalf = Math.abs(offset.amount - wholeMonths) >= 0.5
    date.setMonth(date.getMonth() + wholeMonths)
    if (isHalf) date.setDate(date.getDate() + (offset.amount < 0 ? -15 : 15))
    return date
  }

  const days = offset.unit === 'weeks' ? offset.amount * 7 : offset.amount
  date.setDate(date.getDate() + days)
  return date
}

// The suggested date for one schedule item: from the reveal date when the item has a reveal offset
// and the event has a reveal date, otherwise from the show date. Null with neither.
export const computeScheduledDate = (
  item: PostScheduleItem,
  event: {
    eventStart: string | null
    revealDate: string | null
    castingCallStart?: string | null
    castingCallDeadline?: string | null
  }
): Date | null => {
  const casting = item.castingDate === 'start' ? event.castingCallStart : event.castingCallDeadline
  if (item.castingDate && casting)
    return computeSuggestedDate(casting, { unit: 'days', amount: item.castingDays ?? 0 })
  if (item.revealOffset && event.revealDate) {
    return computeSuggestedDate(event.revealDate, item.revealOffset)
  }
  return event.eventStart ? computeSuggestedDate(event.eventStart, item.offset) : null
}

// YYYY-MM-DD in local time, for feeding a Date into a date input's `value` — deliberately
// not `toISOString().slice(0, 10)`, which converts to UTC first and can land on the wrong
// day depending on the browser's timezone offset.
export const toLocalIsoDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
