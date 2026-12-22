// What happened each time the board reached out to a staff member or volunteer about an event.
// "No answer" is worked out from the saved data, never ticked by hand, so a late reply clears it.

export const NO_ANSWER_AFTER_DAYS = 10

export type StaffOutcome =
  | 'confirmed'
  | 'interested'
  | 'declined'
  | 'not_needed'
  | 'waiting'
  | 'no_answer'

export interface StaffHistoryEntry {
  eventId: string
  eventTitle: string
  eventStart: string | null
  contactedAt: string | null
  outcome: StaffOutcome
}

export const unansweredOutcome = (
  contactedAt: string,
  eventStart: string | null,
  now = new Date()
): 'waiting' | 'no_answer' => {
  const eventPassed = !!eventStart && new Date(eventStart) < now
  const days = (now.getTime() - new Date(contactedAt).getTime()) / 86_400_000
  return eventPassed || days >= NO_ANSWER_AFTER_DAYS ? 'no_answer' : 'waiting'
}

export const UNANSWERED_STREAK_WARNING = 3

// A warning, not a permanent label: the last three answers asked for never came, and any reply
// clears it. One or two missed emails (spam folder, busy month) don't count against anyone.
// `history` is newest first.
export const hasUnansweredStreak = (history: StaffHistoryEntry[]): boolean => {
  const asked = history.filter((h) => h.outcome !== 'waiting' && h.outcome !== 'not_needed')
  return (
    asked.length >= UNANSWERED_STREAK_WARNING &&
    asked.slice(0, UNANSWERED_STREAK_WARNING).every((h) => h.outcome === 'no_answer')
  )
}
